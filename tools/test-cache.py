import os
import re
import subprocess
import sys
from pathlib import Path
from zipfile import BadZipFile, ZipFile

compiler, folder, jobs = sys.argv[1:]
out = Path("build/tests")
archive = Path(folder) / "diagnostics.zip"
binary = Path(compiler).resolve()
library = binary.parent.parent / "lib"
common = {}
if binary.parent == Path("build").resolve() and os.access(binary, os.X_OK):
    try:
        common = {"compiler": binary.read_bytes(), "driver": Path("test.sh").read_bytes(),
                  "selector": Path(__file__).read_bytes(), "cwd": os.fsencode(Path.cwd())}
        modules = list(library.glob("*.flg"))
        common["modules"] = b"\0".join(os.fsencode(f.name) for f in modules)
        for f in modules:
            common["lib/" + f.name] = f.read_bytes()
        native = common["compiler"].startswith((b"\x7fELF", b"MZ", b"\xcf\xfa\xed\xfe"))
        if not native or re.search(rb"(?m)^\s*use\b|@embed", common["lib/core.flg"]):
            common = {}
    except (OSError, KeyError):
        common = {}

def inputs(name):
    path = "tests/" + name
    if not common or not Path(path + ".err").is_file() or Path(path).is_dir():
        return {}
    if any(Path(path + ext).exists() for ext in (".env", ".args")):
        return {}
    try:
        data = {path + ext: Path(path + ext).read_bytes() for ext in (".flg", ".err")}
    except OSError:
        return {}
    source = data[path + ".flg"]
    if b"use" in source or b"@embed" in source or not data[path + ".err"].strip():
        return {}
    return data

def diagnostic(name, data, got):
    path = "tests/" + name
    return (got.startswith(b"error: ") and b"\n  --> " + path.encode() + b".flg:" in got
            and data[path + ".err"].rstrip(b"\n") in got)

previous = {}
try:
    with ZipFile(archive) as saved:
        if common and all(saved.read(k) == v for k, v in common.items()):
            previous = {k: saved.read(k) for k in saved.namelist() if k not in common}
except (OSError, KeyError, BadZipFile, RuntimeError, ValueError):
    pass

pending = []
cases = {}
reused = 0
for name in sys.stdin.read().splitlines():
    data = inputs(name)
    if data:
        cases[name] = data
        got = name + ".got"
        if all(previous.get(k) == v for k, v in data.items()) and diagnostic(name, data, previous.get(got, b"")):
            (out / got).write_bytes(previous[got])
            (out / (name + ".report")).write_bytes(b"")
            (out / (name + ".counts")).write_bytes(b"1 0 0\n")
            reused += 1
            continue
    pending.append(name)
if pending:
    subprocess.run(["xargs", "-n", "1", "-P", jobs, "sh", "test.sh", compiler, ""],
                   input="\n".join(pending) + "\n", text=True, check=True)
print(f"{reused} compiler diagnostics reused")

part = archive.with_suffix(f".{os.getpid()}.part")
try:
    archive.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(part, "w") as saved:
        for path, contents in common.items():
            saved.writestr(path, contents)
        for name, data in cases.items():
            if (out / (name + ".counts")).read_bytes() != b"1 0 0\n" or inputs(name) != data:
                continue
            got = (out / (name + ".got")).read_bytes()
            if not diagnostic(name, data, got):
                continue
            for path, contents in data.items():
                saved.writestr(path, contents)
            saved.writestr(name + ".got", got)
    part.replace(archive)
except OSError:
    if part.exists():
        part.unlink()
