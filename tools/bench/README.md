# Backend measurements

Build a reference compiler from v0.9.0 and keep a copy of it. Build this
checkout with `./build.sh`. On Linux with Clang, run the following commands
from the project root. The CPU selection is optional.

```sh
taskset -c 3 tools/bench/run.sh /path/to/reference/flagc build/flagc
taskset -c 3 python3 tools/bench/compile.py /path/to/reference/flagc build/flagc
taskset -c 3 python3 tools/bench/incremental.py build/flagc
```

## Runtime

[The script](run.sh) builds [the same source](loops.flg) with both
compilers and loads the libraries into one process. [The driver](loops.c)
checks each result against C compiled with `clang -O3` at lengths 0 through
511 with varying alignment. It times 501 calls over 16,384 unsigned 32-bit
values, checks the result again and reports the median of 21 rounds.
Each implementation goes first equally often. The table gives the middle
result of three such runs after the other builds finished. The generated
assembly stays in `build/bench-loops`.

Linux x86-64, Intel Core i5-7500, Clang 14, one CPU. Times are nanoseconds
per element. Smaller is faster.

| Loop | Flag 0.9.0 | Flag 0.10.0 | Clang |
| --- | ---: | ---: | ---: |
| Sum | 0.3595 | 0.0701 | 0.0755 |
| Indexed XOR | 0.3955 | 0.0719 | 0.0761 |
| Sum of x AND 0x00ff00ff | 0.4582 | 0.0733 | 0.0769 |
| Sum of x times its index | 0.5445 | 0.4026 | 0.3476 |
| Sum of x / 7 | 2.3031 | 0.6231 | 0.3075 |
| Running (s + x) times 31 | 1.1185 | 1.1478 | 0.8626 |

The first three loops take the vector path. Division still works on one
element at a time. The last loop carries a dependency between iterations.
Small differences can move with CPU load and code layout. These six loops
do not establish parity on whole programs.

## Compile time

[The timing script](compile.py) builds the same current sources with both
compilers. It rotates the order each round and reports the median of six
runs in milliseconds after a warm-up. These runs used one CPU. A cross
build ran on the other cores during part of the measurement.

| Work without a cache | Flag 0.9.0 | Flag 0.10.0 |
| --- | ---: | ---: |
| Check the compiler | 779.35 | 824.24 |
| Emit assembly for the small loop library | 48.55 | 46.99 |
| Emit assembly for the compiler | 4076.49 | 4193.00 |
| Compile and link the compiler | 3938.90 | 4016.59 |

The assembly runs set `CC=true` to skip the external assembler and
linker. The last row includes one invocation of the system toolchain
with the same prebuilt library and documentation objects. A full
bootstrap builds several stages. The cross build finished during the
last row. Compare the two compilers within each row, since the change
in load made a full build appear faster than emitting assembly alone.

The compiler's x86-64 assembly measured 12,175,130 bytes with 0.9.0
and 11,403,448 with 0.10.0. Assembling the same sources for Linux
with Clang 14 gave the following sizes for the code section of each
object. Both the ARM64 and RISC-V 64 compilers reproduced their own
assembly under QEMU. Code size alone does not predict runtime.

| Target | 0.9.0 `.text` bytes | 0.10.0 `.text` bytes |
| --- | ---: | ---: |
| x86-64 | 2,223,648 | 2,052,934 |
| ARM64 | 3,520,884 | 1,905,852 |

## Incremental builds

[The edit benchmark](incremental.py) starts a new process for every
command. To compare two builds with cache support, pass the older one
first. The script rotates the four commands each round, uses separate
caches for the two binaries and reports the median of 12 rounds after
a warm-up.

```sh
taskset -c 3 python3 tools/bench/incremental.py /path/to/previous/flagc build/flagc
```

The earlier local 0.10 build could isolate a small integer return
without calls. It reused native assembly and always ran the tests.
Both compilers read the same current sources and library. Times below
are milliseconds on one CPU. A cross build ran on other cores, so
compare the four numbers within each row.

| Edit | Earlier clean | 0.10.0 clean | Earlier cached | 0.10.0 cached |
| --- | ---: | ---: | ---: | ---: |
| No change | 75.21 | 74.97 | 23.04 | 22.66 |
| Change a literal in the shared function | 70.11 | 71.40 | 22.10 | 22.53 |
| Change one caller from `leaf(x) + 0` to `leaf(x + 1) * 2` | 73.78 | 78.67 | 82.65 | 25.15 |
| Add or remove `y: i64 = 0` in the shared function | 76.18 | 76.39 | 78.25 | 78.74 |
| Run 120 tests after changing the shared function | 889.17 | 669.41 | 750.25 | 570.14 |
| Check the compiler after changing a vectorization threshold | 853.44 | 818.17 | 855.38 | 113.88 |

The first four rows check a project with ten callers of a shared
function and 990 independent integer functions in ten files. A test
calls all 1,000. A change to one caller can be checked in isolation.
Changing the signature invalidates the ten direct callers. Even
with the independent functions reused, checking that edit can take
as long as a clean check.

The fifth row uses 120 separate tests. Twelve call the edited function,
and the others call an unchanged helper. With `FLAG_CACHE_STATS=1`,
the first run reused zero results. Repeating it reused 120, and the
edit reused 108. The timings include compilation, linking, a launch
check on a cache hit and execution of the remaining tests. A 90% drop
in the number of tests executed saved about 15% of the total time
compared with a clean run of the same compiler.

The last row changes `size < 4 * width` to `size < 5 * width` and back
in a temporary copy of `src/backend/loops.flg`. The earlier build
reused zero of 1,388 entries after the edit. Flag 0.10.0 reused all
1,388 after checking that the new literal fit the recorded integer
type. A change to the expression itself can still require the full
checker.

With one binary the script measures six rounds after a warm-up and
compares clean, unchanged and edited builds. It also runs 1,000
assertions in one test that reads the expected result from the
environment, and emits assembly for the compiler with `CC=true`.
The environment-dependent test always runs.

See [the cache rules](../../docs/Backend.md#incremental-compilation),
[incremental tests](../../docs/Backend.md#incremental-tests) and
[the Blood experiment](Blood.md).
