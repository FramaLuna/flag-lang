# Backend optimizations

Flag generates native assembly with its own backend. The compiler chooses
optimizations from the target and the code it can prove equivalent. No extra
optimizer, runtime dispatch or processor-specific compiler flag is needed.

## Counted loops

```flag
func total(a: &listview[u32], seed: u32) -> u32:
    s := seed
    for x in a:
        s += x
    return s
```

On x86-64 and ARM64 a loop like this can use four 16-byte vectors. The
backend recognizes a forward walk through contiguous 32- or 64-bit integers
with one accumulator. It accepts addition, bitwise AND, OR and XOR. It
can also apply one of those operations to each element with a value
that stays constant throughout the loop, as in `s += x and mask`. It
combines the lanes with the initial value once. Regrouping preserves the low
bits of an integer sum, including when it wraps. Floating-point sums keep
their original order.

Each vector iteration reads 64 bytes. The fast path starts at 64 elements
for 32-bit integers and 32 elements for 64-bit integers. For a positive
length it rounds `length - 1` down to a whole number of vector iterations.
This leaves at least one element for the original scalar loop, which also
handles small inputs. Neither padding nor 16-byte alignment is required.
Calls, writes, atomic operations, early exits and extra loop state prevent
this transformation. RISC-V and WebAssembly keep the scalar reduction.

For indexed loops the compiler can remove a bounds check when the index
starts at zero, the loop enters with a positive length and each back edge
advances by one without reaching that length. The length has to stay the
same. In a loop over `0..a.len`, that proof for `a[i]` says nothing about
`b[i]` when the lengths differ. Debug builds skip both loop transformations.

## Arithmetic, copies and registers

- Integer multiplication by a power of two can use a shift. For native
  32-bit division and remainder by other nonzero constants, the compiler
  can multiply by a scaled reciprocal in 64 bits and shift. It corrects
  the sign for truncation toward zero. The remainder is the dividend
  minus the quotient times the divisor. The existing rules for zero and
  signed overflow still apply.
- A short copy on x86-64 or ARM64 can move 16 bytes at once. Narrower
  accesses handle the tail. Inlined assignments read the source before
  writing to the destination, so overlapping fields copy by value. Local
  values built from smaller stores can use narrower loads.
- When a value lives across a call, the allocator prefers a register the
  call preserves. A dying operand can give its register to the result.
  The allocator can take another free register when the preference
  cannot be met.
- On x86-64, a scaled sum can use `lea` when the following instructions
  have no use for the arithmetic flags. A 32-bit register write can also
  make a later zero extension redundant.
- On ARM64, the backend can put a constant in the instruction, use a
  scaled index or fold a displacement into a load or store. An offset
  outside the available range still needs a separate calculation.

## Incremental compilation

Give each invocation the same private, writable cache directory. For
example, from a project with sources and tests in `src`, run these
commands after each edit.

```sh
flagc src -check -cache .flag-cache
flagc test src -cache .flag-cache
```

The cache is optional and can be deleted between builds. It contains
source text or assembly, so only use a directory you control. Set
`FLAG_CACHE_STATS=1` to see how many entries were reused on stderr.
Leave out `-cache` to build without reading or writing it.

- `-check` still loads and parses the sources, including imports and
  overlays. Identical sources can reuse a successful check. For ordinary
  functions Flag separates the signature from the body. It records the
  direct calls in evaluation order, including repeated and nested calls.
  An edit to a body leaves its callers valid while the signature stays
  the same. A changed signature invalidates the function and its direct
  callers. If their own signatures stay the same, this stops there.
- For example, suppose `outer(x)` calls `middle(x)`, which returns
  `leaf(x) * 2`. Changing that expression to `leaf(x + 1) * 3` can check
  just `middle`. Adding an integer parameter with a literal default to
  `leaf` requires checking `leaf` and `middle` again. Flag can still skip
  the body of `outer`. Changing the call to `other(x)` requires following
  the new call, even when both functions have the same signature.
- Flag can isolate a small body with integer arithmetic, local variables,
  assignments, comparisons in `if` and `while`, and direct calls to
  unambiguous project functions. Parameters, locals and results must
  share the same integer type. With one changed body and the same
  calls in the same order, Flag checks that body in isolation.
  For multiple edits, changed calls or signatures, it walks the program
  in the normal order. It can skip unchanged eligible bodies and still
  follow their calls at the current source locations. Other functions,
  including those in the standard library, count toward the total in
  `FLAG_CACHE_STATS` and are checked normally on this path.
- In larger functions, the checker remembers the integer type required
  by a literal next to a runtime integer in arithmetic, bitwise operations
  and comparisons. For example, after checking `size < 4 * width` with
  a local integer `width`, changing `4` to `5` only requires checking
  that the new number fits. This also works with integer fields. The
  recorded types stay with their function when an earlier function grows.
  When every edit passes this test, the reuse count includes all bodies.
  A change to the operator, an out-of-range value or a constant expression
  such as `4 * 8` requires the regular checks. So does a literal in a
  `defer`, where the same expression can have different types at each exit.
- Overloads, indirect calls, implicit conversions, generics and inline
  functions need the regular checker. Changes to shared inputs such as
  imports or the set of declarations can invalidate the whole snapshot.
  A project using `@embed` always gets a fresh check. An error leaves the
  last successful snapshot intact.
- Native builds check the program, inline functions and lower each
  reachable function. If the instructions, constants, symbol references,
  layouts and label positions match, they can reuse its assembly.
  Functions using the shared floating-point constant pool are regenerated.
  The compiler still emits global data, assembles and links. `run`
  always executes the program.
- The compiler and target must match. Debug builds, memory checking,
  editor queries with `-at` and WebAssembly emission bypass the cache.
  Missing, truncated or incompatible entries cause a fresh build.

## Incremental tests

`flagc test src -cache .flag-cache` can reuse passing results across
invocations. Omit `-cache` to run every selected test. Both commands
compile and link the test binary. Before reusing results, Flag starts
the binary once with `--check` to verify that it loads without running
a test. A launch failure forces normal execution and discards stale
passes. Filters after `--` still select the tests to report.

```flag
func twice(n: i64) -> i64:
    return n * 2

func test_twice():
    assert twice(3) == 6

func test_other():
    assert 4 + 1 == 5
```

After a successful run, changing `n * 2` to `n + n` runs `test_twice`
again. The summary can say `2 passed, 0 failed (1 reused)`. The count
includes the previous pass of `test_other`. A failed test must pass
on a new run before its result can be reused.

To skip a process, Flag checks the test body and follows every direct
call, including calls across files and inlined helpers. It compares the
source of those bodies byte for byte, including branches that the last
run did not take. Signatures, imports, other shared declarations, loaded
library sources, the compiler, target and timeout must still match.

The proof covers small expressions on integers and booleans, local
declarations, comparisons, `if`, returns and simple assertions. Loops,
recursion, indirect or ambiguous calls, external inputs such as the
environment or files, and other operations outside that set require a
fresh run. The compiler also runs the suite afresh when the program can
affect the test runner itself. Examples include context initializers,
overloads of library names, custom operators, foreign code, threading,
modified library sources and extra linker arguments. A change can
therefore run more tests than the ones that directly name the changed
function. Set `FLAG_CACHE_STATS=1` for separate assembly and test counts.
