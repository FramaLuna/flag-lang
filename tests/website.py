"""Check the generated site against the tree the compiler came from."""

import json
import re
import subprocess
import sys
import threading
from html import unescape
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from queue import Queue
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit


HOST = "https://flag-lang.org"
source = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
site = Path("build/site").resolve()


def published(url):
    """The file GitHub Pages serves for a path of the site."""
    path = site / unquote(url).lstrip("/")
    if url.endswith("/"):
        return path / "index.html"
    return path if path.suffix else path.with_name(path.name + ".html")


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
        assert '<link rel="icon" href="/assets/icon.png">' in self.html, path
        assert self.html.count("url(data:font/woff2;base64,") == 3, path
        assert self.html.index('<link rel="expect" href="#end"') < self.html.index('<div id="end">'), path

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name == "id":
                assert value not in self.ids, f"duplicate id {value}"
                self.ids.add(value)
            if name in ("href", "src"):
                self.links.append(value)


docs = {site / "docs" / name for name in ["Guide.md", "Installation.md", "Changelog.md"]}
chapters = set()
for file in [*(source / "docs").glob("*.md"), site / "docs/Examples.md"]:
    manual = site / "docs" / file.name
    assert manual.read_bytes() == file.read_bytes(), f"Markdown differs from {file}"
    docs.add(manual)
    html = manual.with_name(f"{file.stem}-all.html").read_text(encoding="utf-8")
    ids = re.findall(r'<section id="([^"]+)" class="level2">', html)
    parts = file.read_text(encoding="utf-8").split("\n## ")[1:]
    assert len(ids) == len(parts), file
    for anchor, part in zip(ids, parts):
        if anchor == "contents":
            continue
        chapter = manual.with_name(f"{file.stem}-{anchor}.md")
        expected = "## " + part.replace("](#", f"]({file.name}#")
        assert chapter.read_text(encoding="utf-8") == expected, chapter
        chapters.add(chapter)
agents = (site / "llms.txt").read_text(encoding="utf-8")
assert ("Backend optimizations and `-cache`" in agents) == (source / "docs/Backend.md").is_file()
assert {site / link for link in re.findall(r"\]\(([^)]+)\)", agents)} == docs | chapters
assert set((site / "docs").glob("*.md")) == docs | chapters
examples = (site / "docs/Examples.md").read_text(encoding="utf-8")
for program in (source / "examples").glob("*.flg"):
    assert program.read_text(encoding="utf-8").strip() in examples, program
assert not re.search(r"^@\w+@$", examples, re.M), "an example is missing from the release"
moved = site / "docs/Guide.html"
home = site / "docs/index.html"
expected = {site / "index.html"} | {home if path.stem == "Guide" else path.with_suffix(".html") for path in docs}
pages = {path: Page(path) for path in site.rglob("*.html") if path != moved}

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
            chapter = doc.with_name(f"{doc.stem}-{anchor}.html")
            if i == 0 and doc.stem in ("Guide", "Changelog"):
                chapter = home if doc.stem == "Guide" else doc.with_suffix(".html")
            expected.add(chapter)
            assert set(ids) & pages[chapter].ids == {anchor}, chapter
    html = pages[path].html
    code = re.findall(r"^```flag\n(.*?)\n```", doc.read_text(encoding="utf-8"), re.M | re.S)
    blocks = re.findall(r'<pre class="flag"><code>(.*?)</code></pre>', html, re.S)
    assert [unescape(re.sub(r"<[^>]*>", "", block)) for block in blocks] == code, doc
    if code:
        assert any('<span class="keyword">' in block for block in blocks), doc
    assert html.index('href="/docs/Library"') < html.index('href="/docs/Reference"'), doc

assert expected == pages.keys(), f"missing or stale pages: {expected ^ pages.keys()}"
assert '#write-a-program' in pages[home].links
assert '/docs/Overview-functions#functions' in pages[site / "docs/Overview.html"].links
assert '/docs/Library-core#threads' in pages[site / "docs/Library.html"].links
assert '#functions' in pages[site / "docs/Overview-all.html"].links

index = (site / "assets/search-index.js").read_text(encoding="utf-8")
entries = [json.loads(line.removesuffix(",")) for line in index.splitlines()[1:-1]]
for name, anchor, title, group, text, url in entries:
    assert anchor in pages[published(url)].ids, (url, anchor)
    assert not url.endswith("-all"), url
    assert anchor != "contents", f"{name} indexes its hidden contents list"
assert any(row[:3] == ["Library", "fn-read_file", "read_file"] for row in entries)
assert any(row[:2] == ["Reference", "defer"] for row in entries)
symbols = {(group, title) for name, anchor, title, group, text, url in entries if anchor.startswith("fn-")}
for symbol in "sqrt sin cos tan asin acos atan exp log log2 log10 floor ceil round trunc atan2 pow hypot fmod".split():
    assert ("math", symbol) in symbols, symbol
for symbol in "all ends_with upper trim_start trim_end".split():
    assert ("core", symbol) in symbols, symbol

indexed = set()
descriptions = set()
for path, page in pages.items():
    if path != site / "index.html":
        assert page.html.count('aria-current="page"') == 1, path
    assert "Flag programming language</title>" in page.html, path
    if path.stem.endswith("-all"):
        assert '<meta name="robots" content="noindex">' in page.html, path
    else:
        url = re.search(r'<link rel="canonical" href="([^"]+)">', page.html)[1]
        assert url.startswith(HOST) and published(url.removeprefix(HOST)) == path, url
        indexed.add(url)
        description = re.search(r'<meta name="description" content="([^"]+)">', page.html)[1]
        assert description not in descriptions, f"{path.name} repeats the description {description}"
        descriptions.add(description)
    for href in page.links:
        link = urlsplit(href)
        if link.scheme in ("https", "data"):
            assert "flag-lang/tree/" not in href and "framaluna.github.io" not in href, href
            assert not href.startswith(HOST) or href == url, f"{path.name} leaves the site to reach {href}"
            continue
        assert ".html" not in href, f"{path.name} links to {href}"
        assert not link.path or link.path.startswith("/"), f"{path.name} links to {href}"
        target = published(link.path) if link.path else path
        assert target.is_file(), f"{path.name} links to {href}"
        if link.fragment:
            assert unquote(link.fragment) in pages[target].ids, f"{path.name} links to {href}"

sitemap = (site / "sitemap.xml").read_text(encoding="utf-8")
assert set(re.findall(r"<loc>([^<]+)</loc>", sitemap)) == indexed
assert f"Sitemap: {HOST}/sitemap.xml" in (site / "robots.txt").read_text(encoding="utf-8")

print(f"{len(pages)} pages, {len(chapters)} chapters, {len(entries)} search results, all local links and anchors resolve")

if len(sys.argv) > 2:
    results = Queue()

    class Server(SimpleHTTPRequestHandler):
        def translate_path(self, path):
            return str(published(urlsplit(path).path))

        def do_POST(self):
            results.put(self.rfile.read(int(self.headers["Content-Length"])).decode())
            self.send_response(204)
            self.end_headers()

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Server)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    address = f"http://127.0.0.1:{server.server_port}/"
    script = Path(__file__).with_suffix(".js").read_text(encoding="utf-8")
    with TemporaryDirectory(dir=site) as folder, TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        chrome = [sys.argv[2], "--headless", f"--user-data-dir={profile}"]

        def render(url):
            return subprocess.run([*chrome, "--dump-dom", "--virtual-time-budget=5000", address + url],
                                  capture_output=True, text=True, timeout=60, check=True).stdout

        for page, width in [("index.html", 390), ("index.html", 1280), ("docs/Overview.html", 390), ("docs/Overview.html", 1280)]:
            test = Path(folder) / Path(page).name
            html = pages[site / page].html
            test.write_text(html.replace("</body>", f"<script>{script}</script></body>"), encoding="utf-8")
            browser = subprocess.Popen([*chrome, f"--window-size={width},900", address + str(test.relative_to(site))],
                                       stderr=subprocess.DEVNULL)
            try:
                result = results.get(timeout=30)
            finally:
                browser.terminate()
                browser.wait()
            assert result == "passed", f"{page} at {width} pixels: {result}"
        for url in ("docs/Overview#functions", "docs/Overview.html#functions", "docs/Overview#all/functions", "docs/Overview#all"):
            assert '<section id="functions"' in render(url), url
        assert '<section id="manage-memory"' in render("docs/Guide.html#manage-memory")
        print("Feature cards, search, chapter navigation and bookmarks passed")
