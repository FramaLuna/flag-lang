# What a small edit costs in Blood

Blood gives a definition a stable identity and records which results other
definitions used. A caller can depend on the signature of a function without
depending on every expression in its body. When a function changes, the
compiler compares the new results with the old ones. It stops following a
dependency when the result the caller read has stayed the same. Adding an
overload can change what a name resolves to, so searches that found nothing
also matter. See the [query implementation](https://github.com/anomalyco/blood/blob/c3b7430d145ebedb7248e0b92a86780d14c8c211/compiler/query/wave.blood#L1755-L1848)
and the [invalidation tests](https://github.com/anomalyco/blood/blob/c3b7430d145ebedb7248e0b92a86780d14c8c211/compiler/query/session/cutoff_tests.blood#L94-L143).

## Local experiment

[Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28), Linux
x86-64, two workers, offline, daemon disabled. Each of 20 trials used a new
database. Each command started a new process and used that trial's database.
Ten source files each held 100 functions. Ten functions called one more
function in its own file. The project also had two tests.

| Change since the previous check | Median elapsed | Definitions checked in a separate profile |
| --- | ---: | ---: |
| Empty database | 261.27 ms | 1,003 |
| None | 6.47 ms | 0 |
| Change a literal in the shared function | 26.09 ms | 1 |
| Add a parameter with a default to the same function | 36.00 ms | 11 |

The elapsed time includes startup and reading the project. A separate test
run with the Blood VM executed both tests, then reused both results. Editing
the shared function made just the test that called it run again. Blood has
[separate rules for test reuse](https://github.com/anomalyco/blood/blob/c3b7430d145ebedb7248e0b92a86780d14c8c211/compiler/drive/test_run/verdicts.blood#L1008-L1075).
The measurements above cover checking. Native assembly and linking have
different costs, as the [Blood benchmarks](https://github.com/anomalyco/blood-benchmarks/blob/ea998302e1b75bf83ada955fad752a2c7487bb68/README.md#L77-L93)
illustrate.

## Editing with an agent

Blood's [agent guide](https://github.com/anomalyco/blood/blob/c3b7430d145ebedb7248e0b92a86780d14c8c211/skills/blood/SKILL.md#L8-L12)
puts a test run in the edit loop. Checking only the code reachable from
tests can miss an error in an untested entry point. A full project check
still matters before handing back the change.

Native development builds have another way to reuse work. The
[x86-64 worker](https://github.com/anomalyco/blood/blob/c3b7430d145ebedb7248e0b92a86780d14c8c211/compiler/dev_x64/image.blood#L734-L787)
can install changed bodies in an existing image. A changed calling
convention or a deleted slot can require replacing the whole image.
The [ARM64 linker](https://github.com/anomalyco/blood/blob/c3b7430d145ebedb7248e0b92a86780d14c8c211/compiler/dev_arm64/incremental.blood#L1-L86)
relocates code into reserved space and needs a fresh build when that
space runs out. The check timings above do not measure either mechanism.

## What Flag 0.10 reuses

Flag's [optional cache](../../docs/Backend.md#incremental-compilation)
works across processes. For an unchanged check it matches all effective
sources after parsing, including file order and overlays. Each ordinary
function has a position in that declaration order. The checker uses that
position to match functions even when an edit moves later syntax nodes
or changes line numbers. It compares signatures separately from bodies.

For simple integer expressions, Flag tracks direct calls in evaluation
order. When a callee gains an integer parameter with a literal default,
its callers see the new signature. Their callers can keep their previous
checks if the intervening signatures stayed the same. This applies across
files as well. An isolated body edit with the same calls can skip the rest
of the check. A change in the calls themselves takes the normal traversal.
The checker also remembers the type of an integer literal used with a
runtime integer. Changing only such operands to decimal integers that fit
can reuse checks even in functions with more complex control flow.

Replaying the calls from a skipped body matters. The first call of a
function can trigger `@compile_error`, and changing which file first
instantiates equality can change which private operator is visible. The
[regression tests](../../tests/cache_check.flg) exercise nested calls,
cycles, signature changes and transitions from unreachable to reachable
code. They compare the result and diagnostics with a clean check.

For native builds the [backend](../../src/backend/asm.flg) matches each
function after inlining and lowering. It reuses machine-specific assembly.
For [incremental tests](../../docs/Backend.md#incremental-tests), Flag
compares the entire chain of directly called bodies before reusing a
pass. Tests that can observe files, foreign calls, time or environment
changes run every time. The
[measurement script](incremental.py) changes a function called from ten
places and checks the answer against an environment variable on each run.

A more general incremental checker would need to record the results of
overload searches, including misses, and replay the order of implicit and
generic instantiations. The current cache takes the full checking path
when those dependencies could change.
