import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from statistics import median

compilers = sys.argv[1:]
if len(compilers) < 2:
    sys.exit("need at least two compiler binaries to compare; pass a baseline and a new flagc\nusage: compile.py base [other ...] new")
width = max(10, *(len(Path(c).name) for c in compilers))
with tempfile.TemporaryDirectory(dir="build") as folder:
    out = Path(folder) / "flagc"
    print(f"{'median ms':18}", *(f"{Path(c).name:>{width}}" for c in compilers))
    for label, args in [
        ("check", ["src", "-check"]),
        ("small library", ["tools/bench/loops.flg", "-shared"]),
        ("emit assembly", ["src"]),
        ("compile and link", ["src", "-cc", "build/embed/files.o", "build/embed/index.o"]),
    ]:
        env = os.environ.copy()
        if "-cc" not in args:
            env["CC"] = "true"
        samples = [[] for c in compilers]
        sizes = [0] * len(compilers)
        for run in range(7):
            for j in range(len(compilers)):
                i = (run + j) % len(compilers)
                command = [compilers[i], "-o", out, "-keep", *args]
                start = time.perf_counter_ns()
                subprocess.run(command, check=True, env=env)
                elapsed = time.perf_counter_ns() - start
                if run:
                    samples[i].append(elapsed / 1e6)
                if label == "emit assembly":
                    sizes[i] = out.with_suffix(".s").stat().st_size
        print(f"{label:18}", *(f"{median(s):{width}.2f}" for s in samples), flush=True)
        if sizes[0]:
            print(f"{'assembly bytes':18}", *(f"{n:{width}}" for n in sizes))
