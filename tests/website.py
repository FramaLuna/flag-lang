"""Check the generated site against the tree the compiler came from."""

import sys
from html.parser import HTMLParser
from pathlib import Path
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
docs = {file.stem for file in (source / "docs").glob("*.md")}
expected = {site / "index.html"} | {site / "docs" / f"{name}.html" for name in docs | {"Installation", "Changelog"}}
pages = {path: Page(path) for path in site.rglob("*.html")}
assert expected == pages.keys(), f"missing or stale pages: {expected ^ pages.keys()}"

for path, page in pages.items():
    for href in page.links:
        link = urlsplit(href)
        if link.scheme == "https":
            continue
        target = (path.parent / unquote(link.path)).resolve() if link.path else path
        assert target.is_relative_to(site) and target.is_file(), f"{path.name} links to {href}"
        if link.fragment:
            assert unquote(link.fragment) in pages[target].ids, f"{path.name} links to {href}"

print(f"{len(pages)} pages, all local links and anchors resolve")
