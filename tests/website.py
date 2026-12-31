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
        self.feed(path.read_text(encoding="utf-8"))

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
    html = published.with_suffix(".html").read_text(encoding="utf-8")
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
assert expected == pages.keys(), f"missing or stale pages: {expected ^ pages.keys()}"

for doc in docs:
    html = doc.with_suffix(".html").read_text(encoding="utf-8")
    code = re.findall(r"^```flag\n(.*?)\n```", doc.read_text(encoding="utf-8"), re.M | re.S)
    blocks = re.findall(r'<pre class="flag"><code>(.*?)</code></pre>', html, re.S)
    assert [unescape(re.sub(r"<[^>]*>", "", block)) for block in blocks] == code, doc
    if code:
        assert any('<span class="keyword">' in block for block in blocks), doc
    assert html.index('href="Library.html"') < html.index('href="Reference.html"'), doc

index = (site / "assets/search-index.js").read_text(encoding="utf-8")
entries = [json.loads(line.removesuffix(",")) for line in index.splitlines()[1:-1]]
for name, anchor, title, group, text in entries:
    assert anchor in pages[site / "docs" / f"{name}.html"].ids, (name, anchor)
    assert anchor != "contents", f"{name} indexes its hidden contents list"
assert any(row[:3] == ["Library", "fn-read_file", "read_file"] for row in entries)
assert any(row[:2] == ["Reference", "defer"] for row in entries)
symbols = {(group, title) for name, anchor, title, group, text in entries if anchor.startswith("fn-")}
for symbol in "sqrt sin cos tan asin acos atan exp log log2 log10 floor ceil round trunc atan2 pow hypot fmod".split():
    assert ("math", symbol) in symbols, symbol
for symbol in "all ends_with upper trim_start trim_end".split():
    assert ("core", symbol) in symbols, symbol

for path, page in pages.items():
    for href in page.links:
        link = urlsplit(href)
        if link.scheme == "https":
            continue
        target = (path.parent / unquote(link.path)).resolve() if link.path else path
        assert target.is_relative_to(site) and target.is_file(), f"{path.name} links to {href}"
        if link.fragment:
            assert unquote(link.fragment) in pages[target].ids, f"{path.name} links to {href}"

print(f"{len(pages)} pages, {len(chapters)} chapters, {len(entries)} search results, all local links and anchors resolve")

if len(sys.argv) > 2:
    script = Path(__file__).with_suffix(".js").read_text(encoding="utf-8")
    with TemporaryDirectory(dir=site) as folder:
        for page, width in [("index.html", 390), ("docs/Overview.html", 1280)]:
            test = Path(folder) / Path(page).name
            html = (site / page).read_text(encoding="utf-8").replace('="assets/', '="../assets/')
            test.write_text(html.replace("</body>", f"<script>{script}</script></body>"), encoding="utf-8")
            result = subprocess.run([sys.argv[2], "--headless", "--dump-dom", "--virtual-time-budget=5000",
                                     f"--window-size={width},900", f"--user-data-dir={folder}/profile", test.as_uri()],
                                    capture_output=True, text=True, timeout=60)
            assert 'data-test="passed"' in result.stdout, result.stdout[-600:] + result.stderr[-600:]
        print("Feature links, search and chapter navigation passed")
