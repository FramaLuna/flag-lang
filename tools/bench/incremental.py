import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from statistics import median

compiler = sys.argv[1]
with tempfile.TemporaryDirectory(dir="build") as folder:
    root = Path(folder)
    src = root / "src"
    shutil.copytree("src", src)
    loops = src / "backend/loops.flg"
    before = loops.read_text()
    after = before.replace("size < 4 * width", "size < 5 * width")
    assert before != after
    project = root / "project"
    project.mkdir()
    tests = []
    for group in range(10):
        functions = []
        for i in range(group * 100, group * 100 + 100):
            x = "leaf(x)" if i % 100 == 0 else "x"
            functions.append(f"noinline func fn{i}(x: i64) -> i64:\n    return {x} + {i}\n")
            want = "delta + 1" if i % 100 == 0 else "1"
            tests.append(f"    assert fn{i}(1) == {want} + {i}\n")
        (project / f"part{group}.flg").write_text("\n".join(functions))
    test = 'use os\nfunc test_all():\n    delta := trust parse_int(trust env("DELTA"))\n'
    (project / "tests.flg").write_text(test + "".join(tests))
    leaf = project / "leaf.flg"
    versions = [f"noinline func leaf(x: i64) -> i64:\n    return x + {i}\n" for i in (1, 2)]
    caller = project / "part0.flg"
    original = caller.read_text()
    changed = original.replace("leaf(x) + 0", "leaf(x + 1) * 2")
    assert original != changed
    default = versions[0].replace("x: i64", "x: i64, y: i64 = 0")
    suite = root / "suite.flg"
    cases = ["func square(x: i64) -> i64:\n    return x * x\n"]
    for i in range(120):
        expr = f"leaf({i}) > {i}" if i % 10 == 0 else f"square({i}) == {i*i}"
        cases.append(f"func test_{i}():\n    assert {expr}\n")
    suite.write_text("\n".join(cases))
    checks = [
        ("check leaf body", [project, "-check"], leaf, versions),
        ("check caller body", [project, "-check"], caller, [original, changed]),
        ("check leaf signature", [project, "-check"], leaf, [versions[0], default]),
        ("run 120 tests", ["test", suite, leaf], leaf, versions),
    ]
    if len(sys.argv) == 3:
        print("median ms               old clean  new clean old cached new cached")
        checks.insert(0, ("no change", [project, "-check"], leaf, [versions[0]] * 2))
        checks.append(("check compiler", [src, "-check"], loops, [before, after]))
        modes = [(binary, cached, True) for cached in (False, True) for binary in sys.argv[1:]]
        runs = 12
    else:
        print("median ms                    clean  unchanged     edited")
        checks += [
            ("run 1,000 assertions", ["test", project], leaf, versions),
            ("check compiler", [src, "-check"], loops, [before, after]),
            ("emit compiler assembly", [src, "-keep"], loops, [before, after]),
        ]
        modes = [(compiler, False, False), (compiler, True, False), (compiler, True, True)]
        runs = 6
    for label, args, file, edits in checks:
        env = os.environ.copy()
        if "-keep" in args:
            env["CC"] = "true"
        samples = [[] for mode in modes]
        for run in range(runs + 1):
            for offset in range(len(modes)):
                mode = (run + offset) % len(modes)
                binary, cached, edited = modes[mode]
                command = [binary, *args, "-o", root / "out"]
                if cached:
                    command += ["-cache", root / f"cache{mode}"]
                edit = run % 2 if edited else 0
                file.write_text(edits[edit])
                env["DELTA"] = str(edit + 1)
                start = time.perf_counter_ns()
                subprocess.run(command, check=True, env=env, stdout=subprocess.DEVNULL)
                elapsed = time.perf_counter_ns() - start
                if run:
                    samples[mode].append(elapsed / 1e6)
        file.write_text(edits[0])
        print(f"{label:23}", *(f"{median(s):9.2f}" for s in samples), flush=True)
