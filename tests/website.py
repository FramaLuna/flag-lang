"""Check the generated site against the tree the compiler came from."""

import json
import re
import subprocess
import sys
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = set()
        self.links = []
        self.html = path.read_text(encoding="utf-8")
        self.feed(self.html)
        assert '<style>' in self.html and '<script src=' not in self.html, path
        assert 'rel="stylesheet"' not in self.html and 'src="data:image/svg+xml,' in self.html, path
        assert 'rel="preload"' not in self.html, path
        for font in re.findall(r'url\(([^)]+\.woff2)\)', self.html):
            assert (path.parent / font).is_file(), font

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name == "id":
                assert value not in self.ids, f"duplicate id {value}"
                self.ids.add(value)
            if name in ("href", "src"):
                self.links.append(value)


source = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
site = Path("build/site").resolve()
docs = {site / "docs" / name for name in ["Guide.md", "Installation.md", "Changelog.md"]}
chapters = set()
for file in (source / "docs").glob("*.md"):
    published = site / "docs" / file.name
    assert published.read_bytes() == file.read_bytes(), f"Markdown differs from {file}"
    docs.add(published)
    html = published.with_name(f"{file.stem}-all.html").read_text(encoding="utf-8")
    ids = re.findall(r'<section id="([^"]+)" class="level2">', html)
    parts = file.read_text(encoding="utf-8").split("\n## ")[1:]
    assert len(ids) == len(parts), file
    for anchor, part in zip(ids, parts):
        if anchor == "contents":
            continue
        chapter = published.with_name(f"{file.stem}-{anchor}.md")
        expected = "## " + part.replace("](#", f"]({file.name}#")
        assert chapter.read_text(encoding="utf-8") == expected, chapter
        chapters.add(chapter)
agents = (site / "llms.txt").read_text(encoding="utf-8")
assert ("Backend optimizations and `-cache`" in agents) == (source / "docs/Backend.md").is_file()
assert {site / link for link in re.findall(r"\]\(([^)]+)\)", agents)} == docs | chapters
assert set((site / "docs").glob("*.md")) == docs | chapters
expected = {site / "index.html"} | {path.with_suffix(".html") for path in docs}
pages = {path: Page(path) for path in site.rglob("*.html")}

for doc in docs:
    path = doc.with_suffix(".html")
    if doc.stem != "Installation":
        path = doc.with_name(f"{doc.stem}-all.html")
        expected.add(path)
        level = 1 if doc.stem == "Guide" else 2
        ids = re.findall(fr'<section id="([^"]+)" class="level{level}">', pages[path].html)
        for i, anchor in enumerate(ids):
            if anchor == "contents":
                continue
            stem = doc.stem if i == 0 and doc.stem in ("Guide", "Changelog") else f"{doc.stem}-{anchor}"
            chapter = doc.with_name(stem + ".html")
            expected.add(chapter)
            assert set(ids) & pages[chapter].ids == {anchor}, chapter
    html = pages[path].html
    code = re.findall(r"^```flag\n(.*?)\n```", doc.read_text(encoding="utf-8"), re.M | re.S)
    blocks = re.findall(r'<pre class="flag"><code>(.*?)</code></pre>', html, re.S)
    assert [unescape(re.sub(r"<[^>]*>", "", block)) for block in blocks] == code, doc
    if code:
        assert any('<span class="keyword">' in block for block in blocks), doc
    assert html.index('href="Library.html"') < html.index('href="Reference.html"'), doc

assert expected == pages.keys(), f"missing or stale pages: {expected ^ pages.keys()}"
assert '#write-a-program' in pages[site / "docs/Guide.html"].links
assert 'Overview-functions.html#functions' in pages[site / "docs/Overview.html"].links
assert 'Library-core.html#threads' in pages[site / "docs/Library.html"].links
assert '#functions' in pages[site / "docs/Overview-all.html"].links

index = (site / "assets/search-index.js").read_text(encoding="utf-8")
entries = [json.loads(line.removesuffix(",")) for line in index.splitlines()[1:-1]]
for name, anchor, title, group, text, path in entries:
    assert anchor in pages[site / "docs" / f"{path}.html"].ids, (path, anchor)
    assert path == name or path.startswith(name + "-") and not path.endswith("-all"), path
    assert anchor != "contents", f"{name} indexes its hidden contents list"
assert any(row[:3] == ["Library", "fn-read_file", "read_file"] for row in entries)
assert any(row[:2] == ["Reference", "defer"] for row in entries)
symbols = {(group, title) for name, anchor, title, group, text, path in entries if anchor.startswith("fn-")}
for symbol in "sqrt sin cos tan asin acos atan exp log log2 log10 floor ceil round trunc atan2 pow hypot fmod".split():
    assert ("math", symbol) in symbols, symbol
for symbol in "all ends_with upper trim_start trim_end".split():
    assert ("core", symbol) in symbols, symbol

for path, page in pages.items():
    if path.name != "index.html":
        assert page.html.count('aria-current="page"') == 1, path
    for href in page.links:
        link = urlsplit(href)
        if link.scheme in ("https", "data"):
            continue
        target = (path.parent / unquote(link.path)).resolve() if link.path else path
        assert target.is_relative_to(site) and target.is_file(), f"{path.name} links to {href}"
        if link.fragment:
            assert unquote(link.fragment) in pages[target].ids, f"{path.name} links to {href}"

print(f"{len(pages)} pages, {len(chapters)} chapters, {len(entries)} search results, all local links and anchors resolve")

if len(sys.argv) > 2:
    script = Path(__file__).with_suffix(".js").read_text(encoding="utf-8")
    with TemporaryDirectory(dir=site) as folder:
        def render(url, width):
            result = subprocess.run([sys.argv[2], "--headless", "--dump-dom", "--virtual-time-budget=5000",
                                     f"--window-size={width},900", f"--user-data-dir={folder}/profile", url],
                                    capture_output=True, text=True, timeout=60, check=True)
            return result.stdout

        for page, width in [("index.html", 390), ("index.html", 1280), ("docs/Overview.html", 1280)]:
            test = Path(folder) / Path(page).name
            html = pages[site / page].html.replace("url(assets/", "url(../assets/")
            test.write_text(html.replace("</body>", f"<script>{script}</script></body>"), encoding="utf-8")
            dom = render(test.as_uri(), width)
            assert 'data-test="passed"' in dom, dom[-600:]
        for fragment in ("#functions", "#all/functions", "#all"):
            url = (site / "docs/Overview.html").as_uri() + fragment
            assert '<section id="functions"' in render(url, 1280), fragment
        print("Feature links, search, chapter navigation and bookmarks passed")
