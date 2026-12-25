# Standard Library

Every function of the standard library, module by module.

`core` is always available without `use`. Every other module is loaded with `use name`; `flagc` finds it in its built-in library, so you do not pass any extra file. If your program declares a module with the same name as a standard module, your files see yours while the standard library keeps its own. External packages are loaded with `use "path"` (see [Files, folders and the library](Reference.md#files-folders-and-the-library)).

- [How to read this](#how-to-read-this)
- [core](#core): [The program](#the-program), [Files](#files), [Threads](#threads), [Memory](#memory), [Temporary memory](#temporary-memory), [Arenas](#arenas), [Lists, listslices, and listviews](#lists-listslices-and-listviews), [Arrays](#arrays), [Numbers](#numbers), [simd](#simd), [Text](#text), [Printing and formatting](#printing-and-formatting), [Maps](#maps), [Fixed maps](#fixed-maps), [Indexes of your own types](#indexes-of-your-own-types), [C text](#c-text)
- [fs](#fs): files, folders, and paths
- [os](#os): program environment, [other programs](#other-programs), random bytes, [libraries](#libraries), and time
- [json](#json): reading and writing JSON
- [image](#image): reading PNG, JPG, BMP, GIF, and QOI images, and writing PNG
- [sound](#sound): decoding WAV, Ogg Vorbis, and MP3, and writing WAV
- [audio](#audio): playing sounds, music, and samples on any output device on Linux, Windows, macOS, and Android
- [video](#video): decoding H.264 and H.265 video on Linux, Windows, macOS, and Android
- [net](#net): TCP connections, [UDP](#udp), and waiting on multiple sockets
- [math](#math): floating-point math and random numbers
- [utf8](#utf8): UTF-8 character helpers
- [font](#font): TrueType and OpenType fonts and glyph bitmaps
- [bitset](#bitset): fixed-size bit sets
- [ring](#ring): double-ended queue
- [gpudraw](#gpudraw): 2D drawing on the GPU for games and app interfaces
- [window](#window): windows and events on Linux, Windows, macOS, and Android
- [gamepad](#gamepad): game controllers on Linux, Windows, macOS, and Android
- [apk](#apk): packs a program into an app for Android
- [System and GPU bindings](#system-and-gpu-bindings): `vulkan`, `d3d11`, `metal`, `objc`, `x11`, `win32`, `cocoa`, and `android`

---

## How to read this

Each function is listed with its parameters and return type. `$I` stands for any integer type: the `Integer` type alias from `core`, which you can also use in your own `where` clauses (`where $I is Integer`). Functions with the same name and different parameter types are overloads; each call picks the overload that fits best.

**Memory ownership** of returned values is marked with four terms:

| Term | Lifetime and ownership |
|---|---|
| **yours** | Allocated on the heap; you own it and must release it with `free`. |
| **temporary** | Allocated in scratch memory; lives until the enclosing `with scratch():` block ends (see [Temporary memory](Reference.md#temporary-memory)). Copy it to a `&str` or `&list` to keep it longer. |
| **in the arena** | Allocated in the `Arena` you passed; lives until `free` or `clear` is called on that arena (see [Arenas](#arenas)). |
| **a view** | Points into memory you passed in; valid only while that source lives and does not move. **A slice** is the same, and its elements can be changed through it. |

Functions that can fail return their error type in a union. Each module documents the error types it uses.

Functions that abort the program on an invalid argument, such as an out-of-bounds index, a `File` that is not open (its descriptor is negative), or an uninitialized `Thread`, also have a trailing `place: &strview = @here()` parameter. That parameter is omitted from most signatures below so they stay concise; it lets the runtime error point at your call site and can only be passed by name (`place = p`).

---

## core

### The program

- `print(values...)`: writes the values in order to `stdout`, followed by a newline. All arguments are evaluated first (just like a regular call), formatted into one line, and written with a single `write(stdout, line)` so lines from concurrent threads never interleave. Because `print` accepts mixed types, it is built into the language; user functions collect extra arguments of a single type with `..items: T` (see [Extra arguments](Reference.md#extra-arguments)).
- `eprint(values...)`: same as `print`, written to `stderr`.
- `panic(message: &strview, place: &strview = @here()) -> never`: writes `flag: <message>`, the source location, and the call stack to `stderr`, then exits with code `134` (see [Runtime errors](Reference.md#runtime-errors)). A function with its own `place` parameter can forward it (`panic(message, place = place)`) to blame its caller; passing `place = ""` omits the location line and prints only the call stack.
- `on_panic(hook: func(&strview, &strview))`: registers a callback that `panic` runs after printing the message and call stack and before exiting. It receives `(message, place)` for every exit-134 runtime error, including compiler-generated checks. Calling `on_panic` again replaces the previous hook, and the hook may terminate the program with `exit`. A `-shared` library has its own `core`, so the host program's `on_panic` hook does not run for runtime errors inside a loaded library.
- `exit(code: i32) -> never`: terminates the program with `code`. Pending file output is flushed, but `defer` statements do not run.

Command-line arguments live in `args()` in [os](#os), or in `@argc()` and `@argv()` on WebAssembly, where `os` does not build.

### Files

A `File` represents an open file descriptor. `stdin`, `stdout`, and `stderr` are always open; they are constants of `core`, so no local variable may shadow their names. To open files by path, use `open_file` and `create_file` in [fs](#fs).

#### Buffering and flushing

Writes are buffered and sent to the OS in larger chunks so many small writes stay fast. Buffered output is flushed automatically:

- when 64 KiB have accumulated,
- when you call `flush_file`, `flush_all_files`, or `close`,
- before starting another program,
- when the program ends (returning from `main`, `exit`, `panic`, or a failed `assert`),
- before the program blocks to wait: reading from any file, `ready`, `wait_conn` or `receive` in [net](#net), reading from an empty `Channel`, `wait` on a thread or process, `sleep`, or `main` ending while threads still run, so prompts and logs appear before waiting, even when redirected to a file,
- at every newline when the file is a terminal or `stderr`.

`stdout` and `stderr` preserve the order of your calls, and both flush before reading from `stdin`. A crash flushes pending output before printing the crash report, whereas a signal such as Ctrl-C discards buffered output. On WebAssembly every file flushes at each newline, and a trap, which ends the module before its code runs again, loses the text written since the last newline. If another thread is actively writing to a file, automatic flushes (`flush_all_files`, waits, exit, runtime errors, and crashes) flush every other file without blocking on that one, so a thread stuck sending to a slow peer cannot stall the rest of the program.

#### File functions

- `write(f: File, value: $T)`: formats `value` (as `print` does, without a newline) and writes it to `f`: `write(stdout, "name? ")`. Write raw bytes with `write(f, view(data))`: a `&bytesview` formats as a list of numbers, like any other list. Values are formatted in thread-local temporary memory first and handed to the file whole, so concurrent writes from different threads never interleave.
- `read_line(f: File) -> &strview|null|FsError`: reads the next line without its trailing `\n` or `\r\n`, **temporary**, or `null` at end of file. All other bytes are preserved, including zero bytes. Because every line allocates temporary memory, wrap line-reading loops in `with scratch():` (see the example below).
- `read_bytes(f: File, size: i64) -> &bytesview|null|FsError`: waits until some bytes arrive and returns up to `size` of them (never more than 1 MiB at once), **temporary**, or `null` at end of file. Like `read_line`, wrap reading loops in `with scratch():`. A `size` of `0` returns an empty view without reading, and a negative `size` aborts the program.
- `flush_file(f: File) -> FsError?`: flushes buffered writes now and returns the first write error since the previous `flush_file`. Failed writes do not prevent later writes, and writes that the OS cannot accept yet block until it can; call `try flush_file(out)` (or check its return value) when you need to confirm all output succeeded.
- `flush_all_files()`: flushes every open file that is not currently being written by another thread.
- `close(f: File)`: flushes buffered writes and closes `f`. `with file:` closes it automatically via `operator with`. `close` does not report write errors (call `flush_file` first to check them). If another thread is blocked reading `f`, `close` waits for that read to finish. Because a `File` holds a raw OS file descriptor like C, the OS gives that number to the next file that opens, and the old `File` then reads and writes that file; do not use a `File` after closing it.
- `ready(f: File, seconds: f64 = 0.0) -> bool`: reports whether reading `f` will return data or end of file without blocking. Waits up to `seconds` (`0.0` polls immediately; a negative value waits indefinitely). Flushes pending writes first.
- `ready(files: &listview[File], seconds: f64 = 0.0) -> &listview[i64]`: waits until at least one file in `files` is ready or `seconds` elapses, returning the indices of the ready files (**temporary**, empty on timeout).
- `File{fd}`: wraps a file descriptor obtained from C. A negative descriptor aborts the program: `flag: File{-1} is not an open file descriptor`.
- `file(fd: i32, path: &strview) -> File`: wraps `fd` and attaches `path` so errors name it (`cannot write notes.txt: No space left on device`). This is how `open_file` constructs its `File`.

#### Non-blocking reads, standard output errors, and pipes

- **Non-blocking reads**: `ready` lets a game loop or server poll a child process's output or `stdin` without stalling a frame (when `ready(p.output)` is true, `read_bytes(p.output, 65536)` does not wait). A `read_bytes` after `ready` will not block, though `read_line` still waits until a full line or end of file arrives. On Windows, only sockets support OS waiting, so `ready` re-checks pipes and consoles every millisecond; a console becomes ready on any keypress, though reading it may still wait for Enter.
- **Unchecked `stdout` errors**: If writing to `stdout` fails and no `flush_file(stdout)` consumed the error, the program prints `flag: cannot write stdout: No space left on device` at exit and changes a `0` exit code (including `exit(0)`) to `1`. Non-zero exit codes are kept as-is.
- **Broken pipes**: On Linux and macOS, writing to a pipe whose reader has closed (such as `program | head` once `head` exits) terminates the program silently with `SIGPIPE`, matching C (see [Runtime errors](Reference.md#runtime-errors)). Sockets in `net` and pipes to child processes you launch return an error instead.
- **Read-ahead and inheritance**: `stdin` buffers ahead, so a child process started after reading `stdin` will not see bytes already buffered. Files opened by the standard library are not inherited by child processes, even when another thread spawns a process concurrently.

```flag
use fs

func main():
    out := create_file("squares.txt")
    if out is FsError:
        eprint(out)
        return
    for i in 1..4:
        write(out, i * i)
        write(out, "\n")
    failed := flush_file(out)
    if failed is FsError:
        eprint(failed) # cannot write squares.txt: No space left on device
    close(out)

    input := open_file("squares.txt")
    if input is FsError:
        eprint(input)
        return
    with input:
        while true:
            with scratch(): # each line is temporary; release it before reading the next
                line := read_line(input)
                switch line:
                case null:
                    break
                case FsError:
                    eprint(line)
                    break
                case &strview:
                    print("read ", line)

    write(stdout, "your name? ")
    name := read_line(stdin)
    if name is &strview:
        print("hello ", name)
```

#### `FsError` and OS error codes

OS failures in `core`, `fs`, and `os` return `FsError`:

```flag
type error FsError:
    code: i32        # system error number (errno)
    action: &strview # what failed: open, create, read, write, list, make, remove, run...
    path: &strview   # the path, program, or address passed in
```

Printing an `FsError` formats all three fields using the OS message for `code`, for example `cannot open notes.txt: No such file or directory`. For a failed `read_bytes`, `read_line`, or `flush_file`, `path` is a **temporary** copy of the path the file was opened or created with, or that `file` gave, or `the standard input`, `the standard output`, or `the error output` for the standard streams. A negative `code` represents an error with no `errno` equivalent (such as a Windows error code that does not map to `errno`). On WebAssembly `code` is the error number of WASI, which differs from `errno`, and prints as `WASI error 8`.

- `errno() -> i32`: the error code of the last failed C call, or on WebAssembly of the last failed call of WASI. Useful after your own `extern` calls: `eprint(FsError{errno(), "lock", path})`.
- `windows_errno(code: u32) -> i32`: maps a Windows `GetLastError()` code to its C `errno`, or returns `-i32(code)` when no `errno` matches: `FsError{windows_errno(GetLastError()), "lock", path}`.

### Threads

`parallel f(x)` and `Thread[T]` are built into the language (see [Threads](Reference.md#threads)). `core` provides synchronization and thread control:

#### Waiting on threads

- `wait(t: Thread[$T]) -> $T`: waits for `t` to finish and returns its result (`null` for `Thread[null]`). It frees the thread's control block (so each thread may be waited only once) and transfers the thread's temporaries into the waiting thread's scratch memory. Declaring your own `wait` for `Thread` is a compile error (`'wait' on Thread is built into the language and cannot be redeclared`), while `wait` for any other type is a normal overload. Calling `wait` on a zero-initialized `Thread` aborts: `flag: 'wait' called on an uninitialized (never started) Thread`.
- `done(t: Thread[$T]) -> bool`: returns `true` if `t` has finished, without blocking. A subsequent `wait(t)` returns immediately. Data written by the thread is only safe to read after `wait(t)`, not after `done(t)` (reading in between is a data race, and `-memory` warns). Calling `done` on an uninitialized `Thread` aborts: `flag: 'done' called on an uninitialized (never started) Thread`.

#### Locks (`Lock[$T]`)

`Lock[$T]` guards a value stored in its `.value` field so only one thread accesses it at a time. Use `Lock[null]` to guard a section of code with no associated value. Writing bare `Lock` is a compile error: `Lock requires one type argument for the guarded value: Lock[i64], or Lock[null] when guarding code only`.

A `Lock` works at zero with no initialization (`count: Lock[i64]`, then `count.value += 1` inside `with lock(count):`). Locks are reentrant: a thread that already holds a lock can acquire it again without deadlocking, including across calls between a host program and a loaded Flag library.

Pass locks by pointer (`*Lock[$T]`), since copying a `Lock` produces an independent lock. Under `-memory`, the checker warns if `.value` is accessed outside `with lock(x):` while another thread uses that lock (locks held by a caller count for functions it calls), or if an active lock is copied.

- `lock(l: *Lock[$T]) -> Locked`: waits until no other thread holds `l`, then acquires it.
- `operator with(held: Locked)`: releases the lock when the `with lock(x):` block exits.

#### Channels (`Channel[$T, $$size]`)

`Channel[$T, $$size]` is a fixed-capacity, thread-safe queue holding up to `size` values inline (no heap allocation, ready to use at zero; declare it where it lives and pass `*Channel`). `size` must be at least 1: `send`, `receive` and `for` on a channel of size `0` fail to compile with `channel size cannot be 0; a channel must hold at least one value`.

Its internal lock is exposed as `c.queue`. If a thread holds `with lock(c.queue):` and then blocks in `send` or `receive`, the program aborts rather than deadlocking: `flag: deadlock: channel blocked while holding its own queue lock ('with lock(c.queue)'), preventing other threads from making progress`.

- `send(c: *Channel[$T, $$size], v: $T)`: appends `v`, blocking while the channel is full. Sending on a closed channel aborts: `flag: cannot send on a closed channel`.
- `receive(c: *Channel[$T, $$size]) -> $T|null`: removes and returns the oldest value, flushing pending output before blocking if empty. Returns `null` once the channel is closed and empty. On a channel of `T?`, a sent `null` looks identical to closure; iterate with `for v in c` instead.
- `close(c: *Channel[$T, $$size])`: closes `c`. Queued values can still be received; afterward `receive` returns `null`. `with c:` calls `close(c)` when the block exits.
- `for v in c`: receives values until `c` is closed and empty.

#### Atomics (`atomic[T]`)

`atomic[T]` holds an `i32`, `u32`, `i64`, `u64`, or pointer updated lock-free by concurrent threads. Like `simd`, it and its operations belong to the language (see [Atomics](Reference.md#atomics)):

- `get(a) -> T`: atomic load
- `set(a, v)`: atomic store
- `add(a, n) -> T`: atomic fetch-and-add (returns the previous value)
- `swap(a, v) -> T`: atomic exchange (returns the previous value)
- `compare_swap(a, old, new) -> bool`: writes `new` only if `a` equals `old`, returning whether it succeeded

All `core` file functions (including `print`) are safe to call from any thread.

```flag
use os

shared context totals:
    counter: Lock[i64]

func add(times: i32):
    for i in 0..times:
        with lock(totals.counter):
            totals.counter.value += 1

func square_all(jobs: *Channel[i64, 8], results: *Channel[i64, 8]):
    for n in jobs:
        send(results, n * n)
    close(results)

func main():
    workers: &list[Thread[null]] = heap([])
    defer free(workers)
    for k in 0..cores():
        append(workers, parallel add(1000))
    for w in workers:
        wait(w)
    print(totals.counter.value) # 1000 for each core

    jobs: Channel[i64, 8]
    results: Channel[i64, 8]
    t := parallel square_all(jobs, results)
    for n in 1..4:
        send(jobs, n)
    close(jobs)
    for r in results:
        print(r) # 1, 4, and 9
    wait(t)
```

### Memory

#### Heap allocation

- `heap(v: $T) -> *$T`: copies `v` onto the heap (**yours**).
- `heap(text: &strview) -> &str`: allocates an owning `&str` copy on the heap (**yours**), e.g. `heap("text")`.
- `heap(items: &listview[$T]) -> &list[$T]`: allocates an owning `&list` copy (**yours**).
- `heap(items: array[$T, $$n]) -> &list[$T]`: allocates an owning `&list` copied from an array or literal (**yours**). A literal takes the type of its place: `l: &list[u8] = heap([1, 2])`.
- `heap(pairs: fixmap[$K, $V, $$n]) -> &map[$K, $V]`: allocates an owning `&map` copied from a fixed map or map literal (**yours**), e.g. `heap({"a": 1})`.
- `heap(pairs: &map[$K, $V]) -> &map[$K, $V]`: allocates a copy of a `&map` (**yours**).
- `heap(items: emptyarray) -> &list[never]`, `heap(pairs: emptyfixmap) -> &map[never, never]`, and `heap("")`: empty heap-backed owners that do not allocate until they grow (`names: &list[&strview] = heap([])`). `&list[never]` converts to any `&list[T]`, and `&map[never, never]` to any `&map[K, V]`.
- `free(p: *$T)`: releases a single heap allocation returned by `heap(v: $T)`. If `p` points to a `&str`, `&list`, `&map`, or `Arena` (for example from `heap(Arena{})`), `free(p)` invokes that type's `free` instead; cast to `free(p as *byte)` to free the outer heap block itself. Memory allocated in an `Arena` is freed by its arena, not `free(p)`. Freeing a stack variable is a compile error: `cannot free stack memory x; free() only releases heap allocations`.

#### Language primitives

- `ptr(x)`: address of a variable, field, element, or `export func` (see [Calling C](Overview.md#calling-c)).
- `@sizeof(T)`: size of `T` in bytes as an integer literal. Both belong to the language, not `core` (see [Builtins](Reference.md#builtins)).

#### C memory and string functions

`core` exposes these C standard library functions directly (`*byte` corresponds to `void *`, `cstr` to `char *`):

| Function | Signature |
|---|---|
| Allocation | `malloc(size: i64) -> *byte`, `calloc(count: i64, size: i64) -> *byte`, `realloc(at: *byte, size: i64) -> *byte`, `free(at: *byte)` |
| Memory ops | `memcpy(to: *byte, from: *byte, size: i64) -> *byte`, `memmove(to: *byte, from: *byte, size: i64) -> *byte`, `memset(to: *byte, value: i32, size: i64) -> *byte`, `memcmp(a: *byte, b: *byte, size: i64) -> i32`, `memchr(at: *byte, value: i32, size: i64) -> *byte` |
| C strings & parsing | `strlen(s: cstr) -> i64`, `snprintf(into: *byte, size: i64, format: cstr, ...) -> i32`, `strtod(text: cstr, end: *byte) -> f64` |

`*byte` supports byte-level pointer arithmetic with `+` and `-`, so `memcpy(to + 8, from, n)` writes 8 bytes past `to` (see [Arithmetic](Reference.md#arithmetic)).

On WebAssembly there is no C library: `memcpy`, `memmove`, and `memset` are WebAssembly instructions; `malloc`, `calloc`, `realloc`, `free`, `memcmp`, `memchr`, `strlen`, and `strtod` are written in Flag in `core` over the module's memory; and `snprintf` is not available (see [WebAssembly](Reference.md#webassembly)).

#### Out of memory and `try_reserve`

- `out_of_memory() -> never`: flushes pending output without allocating, writes `flag: out of memory` to `stderr`, and exits immediately with code `9`. The library calls it when allocation fails, and you can call it after your own `malloc`.

Programs that must recover from allocation failure (such as a game engine loading a level) can preallocate with `try_reserve`, which returns `NoMemory` instead of exiting, and then populate the container without allocating. `try_reserve` is available on `&list`, `&str`, `&map`, and `Arena`.

```flag
type Enemy:
    hp: i32

func load(enemies: *&list[Enemy], count: i64) -> NoMemory?:
    try try_reserve(enemies, count)
    for i in 0..count:
        append(enemies, Enemy{hp = 10}) # room is already reserved; append will not allocate
    return null
```

`try_reserve` allocates a new block and copies existing data into it, leaving the original data intact if allocation fails. A negative size or a byte count that overflows `i64` also returns `NoMemory` without asking the OS, whereas `reserve` aborts with `flag: out of memory`.

### Temporary memory

- `scratch() -> Scratch`: marks the current position in thread-local scratch memory. `with scratch():` releases every temporary created inside the block when it exits.
- `tmp(size: i64) -> *byte`: allocates `size` bytes in scratch memory (**temporary**).
- `tmp(text: &strview) -> &strview`: copies `text` into scratch memory with a trailing zero byte (**temporary**).
- `tmp(items: &listview[$T]) -> &listslice[$T]`: copies elements into scratch memory (**temporary**), useful for returning a result built in a local `&list` that you then `free`.

### Arenas

An `Arena` carves allocations from large heap blocks and frees them all at once. It starts empty and allocates blocks of 64 KiB (or larger when a single request exceeds 64 KiB). A `&str`, `&list`, or `&map` created in an arena grows inside that arena, and calling `free` on it only empties it without freeing memory.

- `arena(a: *Arena, v: $T) -> *$T`: copies `v` **in the arena**, like `heap(v)`.
- `arena(a: *Arena, text: &strview) -> &str`: copies `text` **in the arena**.
- `arena(a: *Arena, items: &listview[$T]) -> &list[$T]`: copies a listview **in the arena**.
- `arena(a: *Arena, items: array[$T, $$n]) -> &list[$T]`: copies an array or literal **in the arena**.
- `arena(a: *Arena, pairs: fixmap[$K, $V, $$n]) -> &map[$K, $V]`: copies a fixed map or map literal **in the arena**.
- `arena(a: *Arena, pairs: &map[$K, $V]) -> &map[$K, $V]`: copies a map **in the arena**.
- `arena(a: *Arena, items: emptyarray) -> &list[never]` and `arena(a: *Arena, pairs: emptyfixmap) -> &map[never, never]`: empty arena-backed owners (`enemies: &list[Enemy] = arena(level, [])`; see [Arenas](Reference.md#arenas)).
- `clear(a: *Arena)`: resets the arena, releasing all allocations while keeping its blocks for reuse.
- `free(a: *Arena)`: frees all blocks and resets the arena to empty, ready to reuse.
- `reserve(a: *Arena, size: i64)`: ensures room for `size` bytes so subsequent allocations up to that size do not request a new heap block. Each allocation is rounded up to the arena's alignment.
- `try_reserve(a: *Arena, size: i64) -> NoMemory?`: same as `reserve`, returning `NoMemory` if the OS is out of memory.

`Arena` fields: `count` (blocks currently in use), `used` (bytes used in the active block), and `blocks` (all allocated blocks). Printing an `Arena` shows `count` and `used`, never the contents of its blocks.

An `Arena` is not thread-safe without synchronization: give each thread its own arena, or guard shared access with a `Lock`.

### Lists, listslices, and listviews

A `&list[$T]` is an owning, growable list. A `&listslice[$T]` does not own its elements but can edit them in place. A `&listview[$T]` does not own them either and is read-only, like `&strview`: it allows neither `v[i] = x` nor a pointer to an element, and the compiler reports both. Conversions are implicit in one direction only: `&list[$T]` to `&listslice[$T]`, and `&listslice[$T]` to `&listview[$T]`. A `*array[$T, $$n]` converts to `&listslice[$T]`. Lists get their backing memory from `heap` or `arena` (`heap([])` for an empty heap list), and `[]` is the empty listview. Growing an uninitialized list aborts: `flag: this &list has no memory to grow in: give it heap([]) or arena(a, [])` (see [Fat pointers](Reference.md#fat-pointers)).

Each function asks for the least it needs, with a single signature: a listview if it only reads, a listslice if it edits in place, and `*&list` if it grows.

```flag
names: &list[&strview] = heap(["b", "a"])
defer free(names)
sort(names)             # &list -> &listslice
sort(names[0:1])        # cutting an owner or a slice gives a slice
_ = find(names, "a")    # &list -> &listview
```

#### Built-in operations (lists, listslices, and listviews)

- `s[i]`: reads element `i`, and assigns it on a `&list` or a `&listslice`. A compile-time-known negative index (literal or constant) counts from the end (`s[-1]` is the last element). Any out-of-bounds index, including a runtime-computed negative index, aborts the program (see [Runtime errors](Reference.md#runtime-errors)).
- `s[a:b]`: elements `a` through `b - 1`, as **a slice** when `s` is a `&list` or `&listslice`, and as **a view** when it is a `&listview`. Compile-time negative bounds count from the end; `s[a:]` runs to the end and `s[:b]` starts at `0`. Invalid bounds (`a > b` or out of range) abort.
- `for x in s`, `for i, x in s`, and `for x in reverse s`: iterate over elements.
- `a == b`: compares element by element; `print` formats as `[1, 2, 3]`.

#### Mutating lists (`&list[$T]`)

- `append(l: *&list[$T], v: $T)`: appends `v`. The first allocation reserves room for 8 elements, and capacity doubles thereafter.
- `append(l: *&list[$T], items: &listview[$T])`: appends all elements of `items` (safe even when `items` views `l` itself).
- `reserve(l: *&list[$T], want: i64)`: ensures capacity for at least `want` elements so appends up to `want` do not allocate.
- `try_reserve(l: *&list[$T], want: i64) -> NoMemory?`: same, returning `NoMemory` without modifying `l` if allocation fails (see [Memory](#memory)).
- `insert(l: *&list[$T], at: $I, v: $T)`: inserts `v` at `at` (up to `l.len`), shifting later elements right. Like all position-taking functions, `at` counts from `0` and a negative index aborts.
- `pop(l: *&list[$T]) -> $T|null`: removes and returns the last element, or `null` if empty. On a `&list[T?]`, a stored `null` looks the same as empty; check `l.len` first.
- `remove(l: *&list[$T], at: $I) -> $T`: removes and returns the element at `at`, shifting later elements left.
- `clear(l: *&list[$T])`: sets length to `0`, keeping allocated capacity.
- `free(l: *&list[$T])`: releases the list's memory and resets it to empty (in an arena, resets it without freeing). Does not free elements that own memory; free those first.
- `l = items`: when `items` is a `&listslice[$T]` or `&listview[$T]`, copies its elements into `l`, reusing `l`'s buffer. Assigning one `&list` to another shares the same backing buffer instead of copying; write `l = other[:]` to copy into `l`, or `heap(items)` for a new list.

#### Searching, sorting, and reordering

- `find(items: &listview[$T], v: $T) -> i64|null`: index of the first element where `element == v`.
- `find(items: &listview[$T], fits: func($T) -> bool) -> i64|null`: index of the first element for which `fits` returns `true`.
- `contains(items: &listview[$T], v: $T) -> bool`: whether `v` appears in `items`.
- `binary_search(items: &listview[$T], v: $T) -> i64|null`: index of `v` in a sorted view, ordered by `<`.
- `sort(s: &listslice[$T])`: stable O(n log n) in-place merge sort using `<`. Temporarily allocates space for half the elements while sorting.
- `sort(s: &listslice[$T], before: func($T, $T) -> bool)`: stable in-place merge sort using a custom comparator (`before(a, b)` returns `true` when `a` comes before `b`).
- `flip(items: &listslice[$T])`: reverses the elements in place.
- `swap(s: &listslice[$T], i: $I, j: $I)`: swaps elements `i` and `j` in place.

Pass an array via `ptr`, which gives a listslice: `sort(ptr(values))` sorts it in place, and `find(ptr(values), 3)` searches it.

### Arrays

- `a == b` and `a != b`: compare element by element.

Arrays do not support element-wise arithmetic; use [simd](#simd) for lane-wise operations.

### Numbers

- `min(a: $T, b: $T) -> $T`: smaller of `a` and `b` (for any type with `<`).
- `max(a: $T, b: $T) -> $T`: larger of `a` and `b` (for any type with `<`).
- `clamp(x: $T, low: $T, high: $T) -> $T`: restricts `x` to `[low, high]`.
- `clamp(x: simd[$T, $$n], low: $T, high: $T) -> simd[$T, $$n]`: clamps every lane of `x` between scalar `low` and `high`: `clamp(v, 0.0, 1.0)`.
- `abs(x: $T) -> $T`: absolute value for signed integers (`i8`, `i16`, `i32`, `i64`) and floats (`f32`, `f64`). For the most negative value of a signed integer type there is no positive counterpart, so it wraps back to itself (`abs(i8(-128))` is `-128`). For floats, `abs` clears the sign bit like C's `fabs`, so `abs(-0.0)` is `0.0` and a negative NaN becomes positive.
- `lerp(a: $T, b: $T, t: $T) -> $T`: linear interpolation for `f32` and `f64` (`a` when `t` is `0.0`, `b` when `t` is `1.0`).

Transcendental and rounding functions (`sqrt`, `sin`, `floor`, etc.) are in [math](#math).

### simd

These lane-wise operations are built into the language alongside `simd` operators (see [SIMD](Reference.md#simd)):

- `select(m, a, b)`: picks each lane from `a` where mask `m` is `true` and from `b` where `false`. Either `a` or `b` may be a scalar broadcast to all lanes.
- `any(m) -> bool` and `all(m) -> bool`: whether any lane, or every lane, of mask `m` is `true`.
- `sum(v)`: sums the lanes in a fixed reduction order, adding the upper half onto the lower half until one value remains: `(v[0] + v[2]) + (v[1] + v[3])` for 4 lanes.
- `min(a, b)`, `max(a, b)`, `abs(v)`, and `sqrt(v)`: apply the corresponding [Numbers](#numbers) or `math.sqrt` operation lane by lane. `min` evaluates `b if b < a else a` and `max` evaluates `b if a < b else a`, so if either lane is NaN the result is `a`.

`core` adds slice loading:

- `operator =(dest: simd[$T, $$n], src: &listview[$T], place: &strview = @here()) -> simd[$T, $$n]`: loads `$$n` elements from a slice: `v: simd[f32, 4] = values[i:i + 4]` or `simd[f32, 8](values[0:8])`. A mismatched slice length aborts: `flag: simd with 4 lanes requires a slice of length 4, got 5`. Storing back into a slice (`values[i:i + 4] = v`) is built into the language (see [SIMD](Reference.md#simd)).

### Text

A `&strview` is a read-only view of bytes; a `&str` is owning, growable text. Text literals have type `&strview`, and `&str` converts implicitly to `&strview`. Text stores raw bytes, and the library interprets it as UTF-8. Both `&str` and `&strview` also convert implicitly to `&bytesview`, so a function that takes bytes takes text too. This is safe because `&bytesview` is read-only, like `&strview`.

#### Built-in operations

- `s[i] -> byte`: byte at index `i` (compile-time negative indices count from the end). Assigning `s[i] = b` works on `&str`, while `&strview` is read-only (`&strview is read-only; mutate the owning &str instead`).
- `s[a:b] -> &strview`: **a view** of bytes `a` through `b - 1` (`s[a:]` to the end, `s[:b]` from `0`).
- `for c in s` and `for c in reverse s`: yields each UTF-8 character as a `&strview`. Any byte that does not belong to a valid UTF-8 sequence (including overlong encodings, surrogates, and code points above `U+10FFFF`) is yielded alone as a 1-byte view. Forward and reverse iteration produce the exact same pieces, matching `count_chars`, `valid_utf8`, and `first_code` in [utf8](#utf8).
- `a == b` and `a < b`: compare byte by byte.
- `"a" + x`: concatenates text with any printable value (**temporary**).

#### Building and modifying `&str`

- `s += x`: appends any printable value to `s`.
- `s = text`: when `text` is a `&strview`, copies its bytes into `s`, reusing `s`'s buffer. Assigning one `&str` to another shares the buffer instead of copying; write `s = view(other)` to copy into `s`, or `heap(text)` for a new `&str`.
- `add_byte(s: *&str, b: byte)`: appends a single byte.
- `add_char(s: *&str, code: u32)`: appends the Unicode code point encoded as UTF-8, substituting `U+FFFD` for surrogates and values above `0x10FFFF`.
- `reserve(s: *&str, want: i64)`: ensures capacity for at least `want` bytes so appends up to `want` do not allocate.
- `try_reserve(s: *&str, want: i64) -> NoMemory?`: same, returning `NoMemory` on allocation failure.
- `view(s: &str) -> &strview`: **a view** of `s`.
- `free(s: *&str)`: releases `s`'s memory and leaves it empty (in an arena, empties it without freeing).

#### Searching, slicing, and transforming

- `find(s: &strview, part: &strview) -> i64|null`: byte index of the first occurrence of `part`.
- `find_last(s: &strview, part: &strview) -> i64|null`: byte index of the last occurrence of `part`.
- `contains(s: &strview, part: &strview) -> bool`: whether `part` occurs in `s`.
- `starts_with(s: &strview, head: &strview) -> bool` and `ends_with(s: &strview, tail: &strview) -> bool`: prefix and suffix checks.
- `trim(s: &strview) -> &strview`, `trim_start(s: &strview) -> &strview`, and `trim_end(s: &strview) -> &strview`: **a view** with ASCII whitespace (`' '`, `'\t'`, `'\n'`, `'\r'`) stripped from both ends, the start, or the end.
- `split(s: &strview, separator: &strview) -> &listslice[&strview]`: parts separated by `separator`, as views of `s` inside a **temporary** listview. Always returns at least one part; an empty separator returns `[s]`.
- `words(s: &strview) -> &listslice[&strview]`: non-empty runs separated by `' '`, `'\t'`, `'\n'`, and `'\r'`, as views of `s` inside a **temporary** listview, for example to count them with `counts[w] += 1` in `for w in words(text):`.
- `replace(s: &strview, old: &strview, new: &strview) -> &strview`: replaces every occurrence of `old` with `new` (**temporary**).
- `join(parts: &listview[$T], separator: &strview) -> &strview`: joins any printable elements with `separator` between them (**temporary**).
- `lower(s: &strview) -> &strview` and `upper(s: &strview) -> &strview`: converts ASCII letters to lowercase or uppercase (**temporary**).
- `view(bytes: &bytesview) -> &strview`: **a view** reinterpreting bytes as text.

#### Parsing numbers

All three parse the entire string with no leading or trailing whitespace, returning `null` if invalid:

- `parse_int(s: &strview) -> i64|null`: decimal digits with an optional `+` or `-`; returns `null` if the value overflows `i64`.
- `parse_float(s: &strview) -> f64|null`: decimal float with optional sign, decimal point, and exponent, or `inf`/`nan` (e.g. `1.5`, `-2e3`, `.5`, `-inf`).
- `parse_hex(s: &strview) -> u64|null`: 1 to 16 hexadecimal digits without a `0x` prefix.

### Printing and formatting

`print`, `eprint`, `+`, and `+=` on text format values using `operator +=(s: *&str, x: T)`. `core` provides formatters for:

- **integers** (decimal) and **`bool`** (`true` or `false`),
- **floats** (the fewest digits that round-trip to the same float, such as `0.1` and `2.0`, switching to scientific notation for very large or small numbers like `1e+16` and `1e-05`; non-finite values print as `inf`, `-inf`, and `nan`),
- **pointers** (hexadecimal),
- **lists and listviews** (`[1, 2]`), and **maps and fixed maps** (`{a: 1, b: 2}`).

Three formatting helpers wrap values for `print` and `+`:

- `fixed(value: f64, places: i32) -> Fixed` and `fixed(value: f32, places: i32) -> Fixed`: formats with `places` decimal digits, rounding ties to even (`fixed(2.5, 0)` is `2`). Values rounding to zero drop the minus sign (`fixed(-0.4, 0)` is `0`), and negative `places` count as `0`.
- `hex(value: $I, digits: i32 = 0) -> Hex`: formats an integer in hexadecimal with a `0x` prefix and no leading zeros, using the bit width of its type for negative numbers (`hex(255)` is `0xff`, `hex(i8(-1))` is `0xff`, and `hex(-1)` is `0xffffffffffffffff` because an untyped literal is `i64`). `digits` zero-pads to at least that many hex digits without truncating longer values (`hex(u8(7), 2)` is `0x07`).
- `pad(value: $T, width: i32) -> Padded[$T]`: pads any printable value with spaces to `width` characters on the left, or on the right when `width` is negative (`pad(42, 5)` is `   42`, `pad("ab", -4)` is `ab  `). Longer values are never truncated, and helpers compose (`pad(fixed(x, 2), 8)`).

The compiler formats all other types automatically: structs as `Point{x = 1, y = 2}`, tuples as `(1, 2)`, arrays as `[1, 2]`, tagged unions as their active member, and void types by name. Declare your own `operator +=` to customize formatting (see [Printing](Overview.md#printing)).

### Maps

A `&map[$K, $V]` is an owning hash map backed by `heap` or `arena` (`heap({})` for an empty map, `heap({"a": 1})` from a literal).

#### Map operations

- `m[k] -> $V|null`: looks up `k` via `operator [](m: &map[$K, $V], key: $K) -> $V|null`, returning `null` if absent. On a `&map[K, T?]`, use `contains` to distinguish a missing key from a stored `null`.
- `put(m: *&map[$K, $V], key: $K, value: $V)`: inserts or overwrites `key` (same as `m[k] = v`).
- `m[k] += v`, `m[k].field = v`, and `m[k][j] = v`: look up `k` once and update the value in place, inserting a zero-initialized entry if `k` is missing (`counts[word] += 1`, `players[name].score += 10`). Because zero-initialized `&str`, `&list`, and `&map` values have no backing memory, initialize a new entry before growing it (`groups[k] = heap([])`, then `pairs[a][b] += 1` or `append(groups[k], v)`). Passing `m[k]` to a pointer parameter copies the value (zero if missing) and writes it back after the call, so `append(groups[k], v)` updates the list inside the map.
- `ptr(m[k])`: returns a pointer to the value slot in `m`, inserting a zero-initialized entry if `k` is absent. Invalidated if the map grows.
- `contains(m: &map[$K, $V], key: $K) -> bool`: whether `key` is present.
- `reserve(m: *&map[$K, $V], want: i64)`: ensures room for at least `want` keys so `put` calls up to `want` do not allocate.
- `try_reserve(m: *&map[$K, $V], want: i64) -> NoMemory?`: same, returning `NoMemory` on allocation failure.
- `remove(m: *&map[$K, $V], key: $K) -> $V|null`: removes `key` and returns its value, or `null` if absent.
- `clear(m: *&map[$K, $V])`: removes all entries while keeping capacity (and frees owned `&str` keys).
- `free(m: *&map[$K, $V])`: releases the table and leaves the map empty (in an arena, empties it without freeing). Does not free values or non-`&str` keys that own memory; free those first. Owned `&str` keys are freed automatically.
- `for e in m`: yields each `entry[$K, $V]` (with `e.key` and `e.value`) in hash-table order.
- `hash(key) -> u64`: computes a key's hash via `operator hash`. `core` defines `operator hash` for integers, floats (`0.0` and `-0.0` hash identically), and text; the compiler generates it for other hashable types (see [Operators](Reference.md#operators)).

#### Owned text keys (`&map[&str, $V]`)

A `&map[&str, $V]` owns its keys and provides dedicated overloads accepting `&strview`:

- `m[k] = v`, `put(m: *&map[&str, $V], key: &strview, value: $V)`, `m[k] += v`, and `ptr(m[k])` copy new keys into the map's allocator (even from a literal or `&strview`, e.g. `m["port"] = 80`).
- `m[k]`, `contains(m: &map[&str, $V], key: &strview) -> bool`, and `remove(m: *&map[&str, $V], key: &strview) -> $V|null` accept a `&strview` directly (`contains(m, line[:4])`, `remove(m, "port")`).
- `remove`, `clear`, and `free` automatically free the map's `&str` keys.

#### Key requirements

Map keys must support `==` and `operator hash`. Numbers, text, `bool`, enums, pointers, arrays, and structs or tagged unions composed of them support both automatically. If a struct defines a custom `operator ==`, it must also define `operator hash` so equal keys hash equally; using it as a map key without one fails to compile with `Key defines 'operator ==' but not 'operator hash'; equal values must have equal hashes, so define 'operator hash' for Key`.

Because float `nan` is not `==` to itself, inserting `nan` as a key adds a new entry each time and can never be looked up again.

### Fixed maps

A `fixmap[$K, $V, $$max]` stores up to `max` entries inline in insertion order, with no heap allocation and no `free`. An untyped map literal produces a fixed map sized to its entries (`{"a": 1}` is `fixmap[&strview, i64, 1]`). Lookups scan linearly, so fixed maps are meant for small collections.

- `put(m: *fixmap[$K, $V, $$max], key: $K, value: $V) -> MapFull?`: inserts or updates `key`, returning `MapFull` if full. Because an assignment cannot propagate an error, `m[k] = v` does not compile on a fixed map; write `try put(m, k, v)`.
- `m[k] -> $V|null`: looks up `k`.
- `contains(m: *fixmap[$K, $V, $$max], key: $K) -> bool`: whether `key` is present.
- `remove(m: *fixmap[$K, $V, $$max], key: $K) -> $V|null`: removes `key` and returns its value, preserving the order of the remaining entries.
- `clear(m: *fixmap[$K, $V, $$max])`: removes all entries.
- `for e in m`: yields entries in insertion order.

### Indexes of your own types

Indexing a user-defined type (`x[i]`) invokes your `operator []` with the index as written, including negative values (see [Indexing](Overview.md#indexing)). Use `out_of_bounds` to report bounds errors in the same format as built-in containers:

- `out_of_bounds(i: $I, len: i64) -> never`: aborts with `flag: index 5 out of bounds for length 3`.
- `out_of_bounds(from: $I, to: $I, len: i64) -> never`: aborts with `flag: slice 2:9 out of bounds for length 3`.

```flag
type Grid:
    cells: array[i32, 9]

operator [](g: *Grid, i: $I, place: &strview = @here()) -> *i32 where $I is Integer:
    if i < 0 or i >= 9:
        out_of_bounds(i, 9, place = place)
    return ptr(g.cells[i])
```

### C text

#### Null-terminated UTF-8 (`cstr`)

- `cstr`: built-in C string type (pointer to zero-terminated bytes; see [Text](Reference.md#text)). Text literals convert to `cstr` automatically.
- `cstr(text: &strview) -> cstr`: **temporary** zero-terminated copy. C functions stop at the first zero byte, so embedded zero bytes truncate paths or arguments passed to C.
- `c_text(s: &str) -> cstr`: writes a trailing zero byte after `s` in place without copying (valid until `s` is mutated); falls back to a **temporary** copy if `s` has no spare capacity.
- `view(c: cstr) -> &strview`: **a view** of a C string, or `""` for a null pointer.
- `operator +=(s: *&str, c: cstr)`: appends `c` (so `print(c)` works); appends nothing for a null pointer.

#### Null-terminated UTF-16 (`wstr`, Windows)

- `wstr`: built-in Windows UTF-16 zero-terminated string type, used by Win32 `*W` APIs.
- `wstr(text: &strview) -> wstr`: converts UTF-8 to **temporary** zero-terminated UTF-16 (`LoadLibraryW(wstr(path))`). Invalid UTF-8 bytes become `U+FFFD`.
- `tmp(w: wstr) -> &strview`: converts UTF-16 to **temporary** UTF-8, or `""` for a null pointer. Unpaired surrogates become `U+FFFD`.
- `operator +=(s: *&str, w: wstr)`: appends `w` converted to UTF-8 (so `print(w)` works).

---

## fs

Files, folders, and paths. Streaming I/O uses `File` from [core](#files), and failures return `FsError` from `core`. It does not build for WebAssembly (see [WebAssembly](Reference.md#webassembly)).

All files are opened in binary mode, so bytes are identical across platforms. On Windows, paths accept `/` or `\` and are passed to the OS as UTF-16, so Unicode names like `ñ` or `字` work everywhere.

### Reading and writing files

- `open_file(path: &strview) -> File|FsError`: opens an existing file for reading.
- `create_file(path: &strview, append: bool = false) -> File|FsError`: creates or truncates a file for writing. With `append = true`, preserves existing content and appends to the end.
- `read_file(path: &strview) -> &bytes|FsError`: reads the entire file (**yours**). Read it as text with `view(data)`; a `&bytes` prints and concatenates as a list of numbers.
- `write_file(path: &strview, data: &bytesview) -> FsError?`: creates or truncates the file and writes `data`, which can be bytes or text.
- `append_to_file(path: &strview, data: &bytesview) -> FsError?`: appends `data` to the file, creating it if it does not exist.

### Folders and paths

#### Filesystem queries and operations

- `path_exists(path: &strview) -> bool`: whether a file or folder exists at `path`.
- `is_dir(path: &strview) -> bool`: whether `path` is a folder (works even without read permission on the folder).
- `file_size(path: &strview) -> i64|FsError`: size in bytes without opening the file (works even if unreadable). Returns an error for folders.
- `last_modification_time(path: &strview) -> f64|FsError`: last modification time in seconds since 1970 (matching `now()` in `os`), with OS resolution (nanoseconds on Linux/macOS, 100 ns on Windows). Useful for hot-reloading assets: `if last_modification_time(path) iferror 0.0 != loaded_at:`.
- `list_dir(path: &strview) -> &listview[&strview]|FsError`: sorted entry names inside `path`, excluding `.` and `..` (**temporary**).
- `walk_dir(folder: &strview) -> &listview[&strview]|FsError`: sorted paths of all files under `folder` recursively (**temporary**). Symlinks to folders (and junctions on Windows) are listed as entries and not traversed. Fails only if `folder` itself cannot be listed; unreadable subdirectories are skipped.
- `make_dir(path: &strview) -> FsError?`: creates `path` and any missing parent folders; a folder that already exists is not an error. On failure, the error names the first folder that could not be created.
- `remove_file(path: &strview) -> FsError?`: removes a file, an empty folder, or a symbolic link itself.
- `rename_file(from: &strview, to: &strview) -> FsError?`: renames or moves `from` to `to`, replacing `to` if it is an existing file on every system.

#### Path helpers

- `join_path(first: &strview, second: &strview) -> &strview`: joins two paths with a single `/` (**temporary**): `join_path("a/", "/b")` is `a/b`. Returns `second` when `first` is empty.
- `file_name(path: &strview) -> &strview`: **a view** of the part after the last `/`, ignoring a trailing `/`: `file_name("docs/a.txt")` is `a.txt` and `file_name("docs/img/")` is `img`.
- `path_extension(path: &strview) -> &strview`: **a view** from the last `.` onward (`.txt`), or `""` if none, ignoring a trailing `/`. Leading dots on the filename are ignored, so `.bashrc` and `..` have no extension while `.config.json` has `.json`.
- `file_dir(path: &strview) -> &strview`: **a view** up to and including the last `/` (`docs/`), or `./` if there is no directory component. A trailing `/` is ignored: `file_dir("docs/img/")` is `docs/`. The root, `/` or `C:/` on Windows, is its own directory.

---

## os

Program environment, child processes, cryptographic random bytes, dynamic libraries, and time. It does not build for WebAssembly (see [WebAssembly](Reference.md#webassembly)).

### Program and environment

- `args() -> &listview[&strview]`: command-line arguments, starting with the program name. Valid for the lifetime of the program.
- `env(name: &strview) -> &strview|null`: value of an environment variable (**a view**), or `null` if unset.
- `program_path() -> &strview`: full path to the running executable (**temporary**), or `""` if unavailable.
- `current_dir() -> &strview`: current working directory (**temporary**), or `""` if unavailable.
- `change_dir(path: &strview) -> FsError?`: changes the current working directory to `path`.
- `system_name() -> &strview`: `"Linux"`, `"Android"`, `"Darwin"`, or `"Windows"`.
- `cores() -> i64`: number of online CPU cores, useful for sizing worker thread pools.

Standard input is `read_line(stdin)` in [core](#files). On all platforms, paths returned by `os` use `/`, and on Windows paths, arguments, and environment variables are converted from UTF-16 so your program always sees UTF-8.

### Other programs

All buffered file output is flushed before launching a child process. If a process fails to start, these functions return an `FsError` with action `run` (`cannot run gcc: No such file or directory`). Every function takes an optional trailing `folder` parameter for the child's working directory (`""` inherits yours): `run(ptr(["git", "status"]), "../site")`. When `folder` is given, errors include it (`cannot run git in ../site: No such file or directory`), including when `folder` does not exist. On Linux and macOS, a process terminated by a signal returns `128 + signal`.

#### Running to completion

- `run(command: &strview, folder: &strview = "") -> i32|FsError`: runs `command` through the shell (`/bin/sh -c`, or `cmd.exe /d /s /c` on Windows) and returns its exit code. A command not found by the shell returns the shell's exit code (`127` for `sh`).
- `run(program: &listview[&strview], folder: &strview = "") -> i32|FsError`: runs `program[0]` directly without a shell, searching `PATH` and passing the remaining elements as exact arguments. An empty listview fails with `FsError`. On Windows, a name without an extension resolves as `.exe`, and `.bat`/`.cmd` files return `FsError` because `cmd.exe` would re-parse their arguments (run batch files via `run(command)` instead).
- `run_with_output(command: &strview, folder: &strview = "") -> (i32, &str)|FsError`: runs `command` via the shell, and returns its exit code and its combined `stdout` and `stderr` (with original line endings, **yours**). Both streams share one pipe (like `2>&1`) so output stays ordered; note that C programs buffer `stdout` when writing to a pipe until full or exiting.
- `run_with_output(program: &listview[&strview], folder: &strview = "") -> (i32, &str)|FsError`: same as above, without a shell.

```flag
use os

func main():
    git := run_with_output(ptr(["git", "status", "--short"]))
    if git is FsError:
        eprint(git)
        return
    code, text := git
    defer free(text)
    if code == 0:
        print(text)
```

#### Interactive processes (`Process`)

To communicate with a child process while it runs:

- `spawn(program: &listview[&strview], folder: &strview = "") -> Process|FsError`: spawns `program` without a shell (like `run(program)`) and returns immediately with a `Process`. The child's `stderr` goes to yours.
- `p.input` and `p.output`: `File` handles for the child's `stdin` and `stdout`, supporting `write`, `read_line`, `read_bytes`, `ready`, and `close`. Call `close(p.input)` to send end of input, and `close(p.output)` when done reading. Writes to `p.input` are buffered like any file and flush on `flush_file`, reads, `ready`, `done`, and `wait`; writing after the child exits yields a write error from `flush_file` rather than killing your process with `SIGPIPE`.
- `done(p: Process) -> bool`: returns `true` if the child has exited, without blocking.
- `wait(p: *Process) -> i32`: waits for the child to exit, returns its exit code, and resets `p.id` to `0`. A process can only be waited once. `wait` does not close `p.input` or `p.output`, so you can still drain remaining output; conversely, a child that reads until EOF will wait for `close(p.input)`, and a child writing more than a pipe buffer (64 KiB) will block until you read `p.output`.
- `kill(p: Process)`: terminates the child immediately; `wait` then returns `137` (`128 + SIGKILL`) on every system.
- `p.id`: OS process identifier (PID on Unix, handle on Windows). Calling `done`, `wait`, or `kill` when `p.id == 0` (never started or already waited) aborts: `flag: 'kill' called on a Process that is not running (never started or already waited)`. Waiting a copy of an already-waited `Process` also aborts on Linux/macOS (on Windows the handle may have been reused, so never copy a `Process` you wait on).

```flag
use os

func main():
    p := spawn(ptr(["sort"]))
    if p is FsError:
        eprint(p)
        return
    write(p.input, "pear\napple\n")
    close(p.input)
    while true:
        line := read_line(p.output)
        if not line is &strview:
            break
        print(line) # apple, then pear
    close(p.output)
    print(wait(p)) # 0
```

### Random bytes

- `random_bytes(into: &bytesslice)`: fills `into` with cryptographically secure random bytes from the OS (`getrandom` on Linux, `getentropy` on macOS, `BCryptGenRandom` on Windows), suitable for keys and tokens: `key: array[byte, 32]` and `random_bytes(ptr(key))`. If the OS cannot provide random bytes, the program aborts with `flag: cannot read random bytes: ...` rather than returning weak data. (The pseudo-random generator in [math](#random-numbers) is not for secrets.)

### Libraries

A shared library loaded at runtime, such as one compiled with `flagc -shared` (see [Libraries](Reference.md#libraries)), is represented by `Library`. Loading failures return `LoadError`, containing either the OS error (`cannot load ./game.so: cannot open shared object file: No such file or directory`) or a type-layout mismatch (`cannot load ./game.so: type State has different fields in the library and this program`).

```flag
type Library:
    handle: *byte

type error LoadError:
    path: &strview   # the path passed to load_library
    reason: &strview # OS or type-check message, temporary
```

- `load_library(path: &strview) -> Library|LoadError`: loads a shared library using `dlopen` on Linux/macOS (resolving all symbols immediately, kept local from subsequently loaded libraries) or `LoadLibraryW` on Windows. A path without `/` searches the system library paths; write `./game.so` for the current folder.
- `find_symbol(library: Library, name: &strview) -> *byte?`: returns the address of an exported function or variable, or `null` if not found. Cast function pointers with `as`: `step := trust find_symbol(game, "game_step") as extern func(*State, f64)`.
- `unload_library(library: Library)`: flushes the library's output, frees the unloading thread's library scratch memory, and unloads it. `with library:` calls `unload_library` when the block exits. Unloading invalidates all code and data pointers from the library, so unload it only after every thread has left its code and no references remain.

```flag
use os

func main():
    game := load_library("./game.so")
    if game is LoadError:
        print(game)
        return
    version := find_symbol(game, "version")
    if version is *byte:
        print("version ", (version as extern func() -> i32)())
    unload_library(game)
```

### Time

- `now() -> f64`: wall-clock seconds since the Unix epoch (1970-01-01), with fractional seconds.
- `clock() -> f64`: monotonic seconds from an arbitrary start; never jumps backward, so use it to measure elapsed time.
- `date() -> Date`: local calendar date and time.
- `sleep(seconds: f64)`: pauses the calling thread for at least `seconds` (not cut short by signals), usually less than 1 ms more. Flushes pending file output first.

`Date` fields (all `i32`):

| Field | Range / meaning |
|---|---|
| `year` | full year (e.g. `2026`) |
| `month` | `1` to `12` |
| `day` | `1` to `31` |
| `hour` | `0` to `23` |
| `minute` | `0` to `59` |
| `second` | `0` to `59` (or `60` on a leap second) |
| `weekday` | `0` (Sunday) to `6` (Saturday) |

---

## json

Parses RFC 8259 JSON without copying the source text, and formats JSON strings.

```flag
use json

func main():
    d := parse_json("{\"user\": {\"name\": \"ana\", \"tags\": [\"a\", \"b\"]}}")
    if d is NotJson:
        eprint(d)
        return
    defer free(d)
    name: &strview = d["user"]["name"] ifnull "anonymous"
    print(name) # ana
    for tag in d["user"]["tags"]:
        print(tag) # "a", then "b"
    age: i64 = d["user"]["age"] iferror 0
    print(age) # 0, there is no age
```

`parse_json` builds a flat list of nodes referencing slices of the input text, so the input text must stay alive while you use the `Json`. The `Json` is read-only. Indexing it gives a `Value`, a view of one node and the nodes it covers, so a `Value` must not outlive its `Json`. A missing key or index gives a missing `Value`, and indexing that gives another missing one, so lookups chain and you check only at the end.

#### Parsing and freeing

- `parse_json(text: &strview) -> Json|NotJson`: parses strict RFC 8259 JSON. Rejects leading zeros (`01`), trailing dots (`1.`), invalid escapes, unescaped control characters/newlines in strings, unpaired surrogates (`\ud83d`), trailing commas, and nesting deeper than 512 arrays/objects. Does not validate UTF-8 bytes inside strings; use `valid_utf8` in [utf8](#utf8) if needed.
- `free(d: *Json)`: frees the node list (not the source text) and empties `d`.

#### Navigating values

A `Json` works as its root `Value` in everything below.

- `v[name: &strview] -> Value`: the value of key `name` in object `v`. Keys are matched after decoding escapes, and any key works, including ones with `.`.
- `v[index: i64] -> Value`: `index`-th value of an array or object. Walks from the start in O(n); use `for` to go through all of them.
- `for item in v`: yields each value of an array or object in order (nothing for any other kind).
- `for e in entries(v)`: yields each `entry[&strview, Value]` of an object in order, like a `&map`: `e.key` is the decoded key (**temporary**) and `e.value` its value. Yields nothing for any other kind.
- `len(v: Value) -> i64`: number of elements in an array or entries in an object.

#### Reading values

- `kind(v: Value) -> Kind`: value kind: `Nothing`, `Boolean`, `Number`, `Text`, `Array`, or `Object`. JSON `null` and missing values both report `Nothing`.
- `operator =(x: &strview|null, v: Value) -> &strview|null`: decoded string value (**temporary**), or `null` if not `Text`.
- `operator =(x: f64|NotFloat, v: Value) -> f64|NotFloat`: floating-point value, or `NotFloat` if not `Number`.
- `operator =(x: i64|NotInt, v: Value) -> i64|NotInt`: integer value, or `NotInt` if not `Number`, if it has a decimal point or exponent, or if it overflows `i64`.
- `operator =(x: bool|NotBool, v: Value) -> bool|NotBool`: boolean value, or `NotBool` if not `Boolean`.
- `operator =(v: Value, d: Json) -> Value`: the root of `d`, for a function of yours that takes a `Value`: `read_user(Value(d))`.
- `print(v)` and `s += v`: the raw JSON text of `v`.

`NotFloat`, `NotInt`, and `NotBool` are errors whose `found: Kind` is what was there instead (`expected a number, got Text`), so `try` before the assignment converts or returns the error: `try price: f64 = d["price"]`. To use a default instead, write `price: f64 = d["price"] iferror 0.0`. The `&strview|null` conversion gives `null` instead: `name: &strview = d["name"] ifnull "anonymous"`. Keep the union to look at the error: `price: f64|NotFloat = d["price"]`.

#### Writing JSON

- `quoted(text: &strview) -> Quoted`: formats `text` as a properly quoted and escaped JSON string for `+`, `+=`, and `print`.

Build JSON output with `+=` and `quoted`; Flag's standard number formatting already produces valid JSON (except `nan` and `inf`, which JSON does not allow):

```flag
use json

func show_and_build(d: Json, name: &strview, age: i64) -> &str:
    for e in entries(d["user"]):
        print(e.key, " is ", e.value)
    out: &str = heap("")
    out += "{\"name\": " + quoted(name) + ", \"age\": " + age + "}"
    return out
```

#### `NotJson` error and `Json` layout

```flag
type error NotJson:
    reason: &strview
    line: i64
    column: i64
```

`line` and `column` are 1-based, with `column` counting bytes like compiler diagnostics. Printing `NotJson` outputs e.g. `invalid JSON at line 3, column 14: expected ':' after the key`.

`Json` exposes `nodes: &list[JNode]`, and a `Value` exposes `nodes: &listview[JNode]`, starting at its own node. Each `JNode` has `kind: Kind`, `text: &strview` (its raw JSON text, a view of the input), `size: i64` (total nodes covered including descendants), and `escaped: bool` (whether a `Text` node contains escapes). Inside an `Object`, each key is stored as a `Text` node immediately preceding its value node.

---

## image

Decodes PNG, JPG, BMP, GIF, and QOI files into 8-bit RGBA, and encodes PNG files. A program includes only the formats it calls.

```flag
use fs
use image

func main():
    data := read_file("photo.jpg")
    if data is FsError:
        eprint(data)
        return
    defer free(data)
    photo := decode_jpg(data)
    if photo is ImageError:
        eprint(photo) # e.g. cannot read jpg; the file ends before marker EOI
        return
    defer free(photo)
    print(photo.width, "x", photo.height)
    file := encode_png(photo)
    defer free(file)
    _ = write_file("photo.png", file)
```

Every decoder takes a complete file in memory (such as from `read_file` or `@embed`) and returns `ImageError` on truncated or malformed data. In a file that uses `image`, no variable can be named `image`.

```flag
type Image:
    width: i32
    height: i32
    pixels: &list[u8] # 8-bit RGBA, rows from top to bottom (the image owns it)

type error ImageError:
    reason: &strview
```

- `free(picture: Image)`: frees `picture.pixels`.

Printing an `ImageError` shows its reason, for example `cannot read png; chunk IDAT does not match its crc`. A reason that includes a name or number is **temporary**.

#### PNG

- `decode_png(data: &bytesview) -> Image|ImageError`: decodes a PNG file (**yours**). Supports color types 0, 2, 3, 4, and 6; bit depths 1, 2, 4, 8, and 16; palettes; `tRNS` transparency; and Adam7 interlacing. Keeps the high byte of 16-bit samples. Verifies every chunk CRC and the Adler-32 checksum, and skips unused ancillary chunks.
- `encode_png(picture: Image) -> &bytes`: encodes `picture` as an 8-bit RGBA PNG (**yours**), choosing a filter per row and compressing with deflate using fixed Huffman codes. Aborts if width or height is below 1, or if `pixels` does not hold `width * height * 4` bytes.

#### JPG

- `decode_jpg(data: &bytesview) -> Image|ImageError`: decodes a JPG file (**yours**). Supports baseline, extended, and progressive Huffman coding with 8-bit samples; any valid sampling factors; restart intervals; and grayscale, YCbCr, RGB, CMYK, and YCCK color. Reads CMYK inverted, as Adobe software writes it. Blends subsampled components covering at most two pixels in each direction; larger or uneven ratios repeat. Matches libjpeg-turbo output, except when chroma is 1 or 2 samples wide. Ignores Exif orientation and color profiles. Returns `ImageError` for arithmetic coding, 12-bit samples, lossless or hierarchical files, and files with far more scans than their size justifies.

#### BMP

- `decode_bmp(data: &bytesview) -> Image|ImageError`: decodes a BMP file (**yours**). Supports Windows and OS/2 headers; 1, 2, 4, 8, 16, 24, and 32 bits per pixel; bit fields (with alpha when present); and RLE4 and RLE8. Pixels skipped by RLE are transparent.

#### GIF

- `decode_gif(data: &bytesview) -> Animation|ImageError`: decodes all frames of a GIF file (**yours**), each composited onto the previous frames. Undrawn areas and areas cleared by restore-to-background are transparent, as in browsers. Frame delays below 0.02 seconds become 0.1 seconds, also matching browsers. Returns `ImageError` if total pixels across all frames exceed 2^28 (1 GiB of RGBA).
- `frame_pixels(a: Animation, frame: i64) -> &listview[u8]`: returns the RGBA pixels of one frame (**a view**), suitable for `texture_from_pixels` in [gpudraw](#gpudraw).
- `free(a: Animation)`: frees `a.pixels` and `a.seconds`.

```flag
type Animation:
    width: i32
    height: i32
    pixels: &list[u8] # of every frame, one after another (the animation owns both lists)
    seconds: &list[f64] # that each frame shows
```

#### QOI

- `decode_qoi(data: &bytesview) -> Image|ImageError`: decodes a QOI file (**yours**).

---

## sound

Decodes WAV, Ogg Vorbis, and MP3 audio, either all at once or in chunks, and encodes WAV. It does not play audio and has no OS dependencies, so it also builds for WebAssembly. A program includes only the formats it calls.

```flag
use fs
use sound

func main():
    data := read_file("jump.ogg")
    if data is FsError:
        eprint(data)
        return
    defer free(data)
    jump := decode_ogg(data)
    if jump is SoundError:
        eprint(jump) # e.g. cannot read ogg; the file has no Vorbis stream
        return
    defer free(jump)
    print(jump.samples.len / jump.channels, " frames at ", jump.rate, " Hz")
    file := encode_wav(jump)
    defer free(file)
    _ = write_file("jump.wav", file)
```

A frame is one sample per channel. Samples are interleaved (left, right, left, right, ...) in the range `-1.0` to `1.0`; lossy formats can slightly exceed those bounds. Multichannel audio uses WAV channel order (for example, front left, front right, center, LFE, then the rest).

#### Whole sounds

- `decode_wav(data: &bytesview) -> Sound|SoundError`: decodes a WAV file (**yours**). Supports 8-, 16-, 24-, and 32-bit PCM integers, 32- and 64-bit floats, A-law, and mu-law, including `WAVE_FORMAT_EXTENSIBLE`. If the `data` chunk extends past the end of the file, decoding stops at end of file.
- `decode_ogg(data: &bytesview) -> Sound|SoundError`: decodes the first Vorbis stream in an Ogg file (**yours**), supporting all of Vorbis I. Other streams in the file are skipped.
- `decode_mp3(data: &bytesview) -> Sound|SoundError`: decodes an MP3 file (**yours**): MPEG 1, 2, and 2.5 Layer III at constant, variable, or free bit rates. Skips ID3 and APE tags, and trims encoder delay and padding when a LAME header gives them. The first frame fixes the sample rate and channel count; later frames with a different channel count are converted, and frames with a different rate are skipped.
- `encode_wav(s: Sound, bits: i64 = 16) -> &bytes`: encodes `s` as a WAV file (**yours**). Uses 16- or 24-bit signed integers (rounded and clamped to range), or 32-bit floats (unmodified). Aborts if `bits` is not 16, 24, or 32; if `channels` or `rate` is below 1; if a frame takes more than 65535 bytes; if `samples` does not hold whole frames; or if the file would exceed 4 GiB.
- `free(s: Sound)`: frees `s.samples`.

```flag
type Sound:
    rate: i32 # frames per second, where a frame is one sample of each channel
    channels: i32
    samples: &list[f32] # frame by frame, from -1.0 to 1.0 (the sound owns it)
```

#### Piece by piece

Decoding a full song into memory takes about 80 MB. A `SoundDecoder` streams frames from the compressed bytes instead:

```flag
use sound

func loudest(song: &bytesview) -> f32|SoundError:
    d := try mp3_decoder(song)
    defer free(d)
    piece: &list[f32] = heap([])
    defer free(piece)
    reserve(piece, 1024 * d.channels)
    most: f32 = 0.0
    while read_frames(d, piece, 1024) > 0:
        for x in piece:
            most = max(most, abs(x))
        clear(piece)
    return most
```

- `wav_decoder(data: &bytesview) -> SoundDecoder|SoundError`, `ogg_decoder(data: &bytesview) -> SoundDecoder|SoundError`, and `mp3_decoder(data: &bytesview) -> SoundDecoder|SoundError`: create a decoder (**yours**) at the start of the audio. It holds **a view** of `data`, which must outlive the decoder.
- `read_frames(d: *SoundDecoder, into: *&list[f32], frames: i64) -> i64`: appends up to `frames` frames to `into` and returns the number of frames appended. Returns fewer only at the end of the audio, and `0` after it.
- `rewind(d: *SoundDecoder)`: resets the decoder to the start.
- `free(d: *SoundDecoder)`: frees the decoder's memory and sets its frame count to `0`.

Readable `SoundDecoder` fields: `rate`, `channels`, and `frames` (the total frame count; a damaged file may end earlier).

A decoder allocates only when created (4 KB for WAV, 70 KB for MP3, and about 1 MB for stereo Ogg, never more than 64 MB). `read_frames` allocates only if `into` needs to grow, so `reserve` `into` ahead of time on real-time threads. A decoder can move to another thread, but only one thread may use it at a time. Each call decodes only the blocks it needs (up to 1152 frames per block for MP3 and 4096 for Ogg) and scans at most 256 KiB of the file for the next one; past that, the sound ends. On one core at 44.1 kHz stereo, decoding runs over 1500x real time for WAV, about 300x for Ogg, and about 250x for MP3.

#### Damaged files

`SoundError` is returned when file headers cannot be read, or when whole-file decoding exceeds the size limit. After the headers, corruption affects only the damaged region: undecodable MP3 frames produce silence, and Ogg pages with bad checksums are skipped. Whole-file decoding allows at most 64 samples per byte of input, or 2^26 samples if larger (only long silence exceeds this; use a `SoundDecoder` instead). Ogg files allow at most 2^20 codebook values.

```flag
type error SoundError:
    reason: &strview
```

Printing a `SoundError` shows its reason, for example `cannot read wav; the file ends before chunk data`. A reason that includes a number is **temporary**.

---

## audio

Plays sounds, music, and program-generated samples on any output device on Linux (PulseAudio, PipeWire, or ALSA), Windows (WASAPI), macOS (AudioQueue), and Android (AAudio). Plays audio decoded by [sound](#sound).

```flag
use audio
use fs
use os
use sound

func main():
    out := start_audio_output()
    if out is AudioError:
        eprint(out)
        return
    defer stop_audio_output(out)
    data := read_file("song.ogg")
    if data is &bytes:
        song := play_bytes(out, data, ogg_decoder, volume = 0.5, loop = true)
        free(data)
        if song is SoundError:
            eprint(song)
    beep := Sound{48000, 1, heap([])}
    defer free(beep)
    for k in 0..4800:
        append(beep.samples, f32(0.2 if k / 60 % 2 == 0 else -0.2))
    for k in 0..4:
        _ = play_sound(out, beep, speed = 1.0 + 0.25 * f64(k))
        sleep(0.5)
```

An `AudioOutput` is one mix playing on one device, with its own thread, voices, streams, and master volume. A `Voice` is what `play_sound` or `play_bytes` plays on an output, and an `AudioStream` is what `play_stream` plays: samples the program pushes while they play. The three are unique IDs that are never reused after they end. Using a `Voice` or an `AudioStream` after it has ended or been stopped is safe: `is_playing` returns `false`, `available_frames` and `push_samples` return `0`, and the other functions do nothing. Active voices never hold pointers to your memory, so you can free a `Sound` or compressed file bytes as soon as playback starts. Every function is safe to call from any thread.

```flag
type AudioDevice:
    id: &strview
    name: &strview

type AudioOutput:
    id: i64

type Voice:
    id: i64

type AudioStream:
    id: i64

type error AudioError:
    reason: &strview
```

Printing an `AudioError` shows its reason (**temporary**).

- `audio_devices() -> &listview[AudioDevice]`: the output devices on the machine, the default one first (**temporary**). `name` is what the user sees, like `Headphones (USB Audio)`. `id` is what `start_audio_output` takes, and it stays the same across runs, so a program can save the user's choice. Returns an empty list if there is no sound system. On Android it holds only `default`, since the system sends the sound where the user hears it: headphones, speaker, or a Bluetooth device.
- `start_audio_output(device: &strview = "") -> AudioOutput|AudioError`: starts a mixer thread and connects it to the device whose `id` is `device`, or to the default device for `""`. Returns `AudioError` if no device has that `id`, if the machine has no output device or sound system, or if the audio system does not respond within 5 seconds.
- `stop_audio_output(out: AudioOutput)`: fades out the voices and streams of `out`, waits about 60 ms for the fade to play out, closes the device, and ends the thread. Exiting without stopping simply cuts off playback.
- `set_master_volume(out: AudioOutput, volume: f64)`: sets the overall volume for everything playing on `out`, from `0.0` (silence) to `4.0` (`1.0` when it starts).

On `AudioOutput{}`, which never started, or on an output that was stopped, any new voice or stream ends immediately, and `stop_audio_output` and `set_master_volume` do nothing. So a program whose output failed to start can go on with `AudioOutput{}` and no sound. If the device disconnects while an output is running, its voices and streams keep advancing in silence while its thread tries to open the device again every second. On Windows, an output on the default device also switches automatically when the default output device changes. On Android the sound goes on while the user is in another app; to stop it, pause the voices when the window gets `Resized` with `0, 0`.

#### Playing

- `play_sound(out: AudioOutput, s: Sound, volume: f64 = 1.0, pan: f64 = 0.0, speed: f64 = 1.0, loop: bool = false) -> Voice`: plays a copy of `s` on `out`, mixed with everything else playing on it. Copying one second of stereo audio takes about 0.2 ms, so use `play_bytes` for audio lasting minutes.
- `play_bytes(out: AudioOutput, data: &bytesview, decoder: func(&bytesview) -> SoundDecoder|SoundError, volume: f64 = 1.0, pan: f64 = 0.0, speed: f64 = 1.0, loop: bool = false) -> Voice|SoundError`: plays compressed audio from a copy of `data`, decoding it in chunks as it plays. Pass `wav_decoder`, `ogg_decoder`, or `mp3_decoder` from [sound](#sound) as `decoder`. Looping has no gap.
- `play_stream(out: AudioOutput, rate: i32, channels: i32, seconds: f64 = 0.1) -> AudioStream`: plays samples pushed by the program on `out`, buffering up to `seconds` of audio (`0.01` to `10.0`). A larger buffer tolerates longer pauses between pushes, with higher latency.
- `available_frames(s: AudioStream) -> i64`: returns how many frames `s` can accept now, or `0` once `s` has ended.
- `push_samples(s: AudioStream, samples: &listview[f32]) -> i64`: pushes interleaved samples to `s` and returns how many frames were accepted, up to `available_frames(s)`. A stream that runs out of samples fades out, and fades back in when more samples arrive.

Up to 128 voices and streams together can play at once on each output; beyond that limit, a new one ends immediately. A voice or stream also ends immediately if its rate or channel count is 0 or negative, or if it has more than 255 channels.

```flag
use audio
use math

func fill(synth: AudioStream, hertz: f64, angle: *f64): # each frame
    samples: &list[f32] = heap([])
    defer free(samples)
    for k in 0..available_frames(synth):
        append(samples, f32(0.1 * sin(angle.*)))
        angle.* += 2.0 * PI * hertz / 48000.0
    _ = push_samples(synth, samples)
```

#### Voices and streams

- `is_playing(v: Voice) -> bool`: returns `false` once `v` has ended or been stopped. A paused voice still counts as playing, and a stream stays playing until stopped.
- `set_volume(v: Voice, volume: f64)`: sets the voice volume from `0.0` (silence) to `4.0`, where `1.0` is the sound's original volume.
- `set_pan(v: Voice, pan: f64)`: sets stereo balance from `-1.0` (left only) to `1.0` (right only). At `0.0`, both sides play at full volume.
- `set_speed(v: Voice, speed: f64)`: sets playback speed from `0.01` to `100.0`, changing pitch as well. A voice advances at most 384000 source frames per second.
- `set_loop(v: Voice, loop: bool)`: enables or disables looping. When turned off, the voice ends with the current loop, or after the next one if the current loop has less than 20 ms left.
- `set_paused(v: Voice, paused: bool)`: pauses or resumes playback from the current position.
- `stop(v: Voice)`: stops the voice.

`is_playing`, `set_volume`, `set_pan`, `set_speed`, `set_paused`, and `stop` also take an `AudioStream` in place of the `Voice`. `set_loop` does not, since a stream has no end to loop back from.

Changes to volume, pan, pause, and stop fade over 5 ms to prevent clicks.

#### The mix

Each output mixes to 48 kHz stereo `f32`, which the system converts to the device format. Mono audio plays on both channels. For more than two channels (in WAV channel order), the center channel and side or rear channels mix into both channels or their side at -3 dB (the back center channel in 7-channel audio mixes into both at -6 dB), while LFE and channels past the eighth are ignored. The mixed output is clamped to full volume, which distorts when many loud sounds overlap; lower the master volume to leave headroom.

Audio at another rate or speed is resampled with a 32-tap windowed sinc filter (widened when faster than the mix to prevent aliasing) using 128 linearly interpolated phases. Up to 80% of half the sound's sample rate, gain is accurate within 0.001 dB and error is under -88 dB; at 84% error is under -56 dB, and frequencies from there to half the rate roll off. A 48 kHz sound at speed `1.0` passes through bit-for-bit unchanged.

Playback latency is about 50 ms (40 ms buffered ahead by the system and up to 10 ms until the next mix block), plus device latency. Mixing 32 stereo voices at 44.1 kHz uses about 5% of one core on a 3.4 GHz Core i5-7500, and 9% at double speed.

On Linux, `audio` loads `libpulse.so.0` to list devices and `libpulse-simple.so.0` to play (both cover PulseAudio and PipeWire), and falls back to `libasound.so.2` (ALSA) if no sound server responds. Together, they cover standard Ubuntu, Debian, Fedora, Arch, and openSUSE desktops. On Windows it links `ole32`, and on macOS it links the `AudioToolbox`, `CoreAudio`, and `CoreFoundation` frameworks.

---

## video

Decodes H.264 and H.265 video with the decoder of the system: MediaCodec on Android, Media Foundation on Windows, VideoToolbox on macOS, and `libavcodec` (FFmpeg) on Linux. The first three use the video chip of the machine where the system gives it. The module decodes pictures, not files: the program brings the bytes of each picture from the network or from a file it reads itself. It has no MP4 reader and no sound.

```flag
use gpudraw
use os
use video

func show(s: GpuScreen, d: *VideoDecoder, shown: *VideoTexture, data: &bytesview): # in a frame, with the picture that arrived
    failed := send_picture(d.*, data, clock())
    if failed is VideoError:
        eprint(failed)
    if next_picture(d):
        update_texture(s, shown, d.picture)
    draw_texture(s, shown.texture, 0.0, 0.0, WHITE)
```

```flag
type VideoDecoder:
    picture: VideoPicture
    time: f64

type VideoPicture:
    width: i32
    height: i32
    bytes: &list[u8]
    bt709: bool
    full: bool

type error VideoError:
    reason: &strview
```

- `h264_decoder(live: bool = false) -> VideoDecoder|VideoError` and `h265_decoder(live: bool = false) -> VideoDecoder|VideoError`: opens a decoder. Returns `VideoError` if the system has none for that video.
- `send_picture(d: VideoDecoder, data: &bytesview, time: f64) -> VideoError?`: gives the decoder one whole picture in Annex B format, where each part starts with the bytes `0 0 1` or `0 0 0 1`. `time` is when to show the picture, in seconds; it comes back in `d.time`. Send the pictures in the order the video has them. The first one must be a key picture with its parameter sets (SPS and PPS, and VPS in H.265).
- `next_picture(d: *VideoDecoder) -> bool`: puts the next decoded picture in `d.picture` and its time in `d.time`, or returns `false` if none is ready. The decoder reuses `d.picture.bytes` for the next picture and frees them itself.
- `end_video(d: VideoDecoder)`: says that no more pictures will come, so `next_picture` gives the ones the decoder was still holding. To play another video or to jump to another part, open a new decoder.
- `free(d: VideoDecoder)`: closes the decoder and frees its picture.
- `image_from_picture(p: VideoPicture) -> Image`: converts a picture into an RGBA image (**yours**). It is exact but slow, for saving a picture or looking at its pixels. To show video use `update_texture` of [gpudraw](#gpudraw), which converts it on the GPU.

A decoder holds only a few pictures: call `next_picture` until it returns `false` after each `send_picture`, or `send_picture` fails with `the decoder is full`. Pictures come out in the order of their times, which is not the order they were sent in when the video has B-frames.

With `live = true` the decoder gives each picture as soon as it can, and `next_picture` skips to the latest one. It is for video that is happening now, such as a game or a camera sent over the network, encoded without B-frames (`-tune zerolatency` in FFmpeg). It keeps the machine faster and uses more battery, so leave it out when you play a recording.

`bytes` holds the light of each pixel, and after it the blue and the red of each block of 2 by 2, both in rows of `(width + 3) / 4 * 4` bytes. `bt709` tells which standard the colors follow, BT.709 or BT.601, and `full` whether the light goes from 0 to 255 or from 16 to 235. A video that does not say it counts as BT.709 from 720 rows up. Only video with 8 bits per color and 4:2:0 is decoded, which is what cameras, phones, and streaming use; with any other, `send_picture` returns an error.

| System | What it needs |
|---|---|
| Android | Nothing |
| Windows | Nothing for H.264, except in the N editions, which need the Media Feature Pack. H.265 needs HEVC Video Extensions, from the Microsoft Store. |
| macOS | Nothing |
| Linux | `libavcodec`, which nearly every desktop has. The processor decodes. |

The video chip of each phone has its limits, such as 128x128 to 1920x1088 on a cheap one from 2022. Android decodes a video outside them with the processor, which uses more battery. If the phone cannot decode a video at all, as with 10 bits per color, `send_picture` returns the error, maybe some pictures later. Android can also take the decoder away from an app in the background. In both cases every `send_picture` that follows fails: free the decoder, open another one, and go on from a key picture.

To save battery on a phone:

- Stop sending pictures while the window is `0` by `0`, and the decoder rests.
- Pass the rate of the video as `limit` to `frame`: many screens show 90 or 120 frames per second, and a video has 60 at most.
- Encode the video at the size it is shown. A larger one costs more to receive, to decode, and to draw.

From `send_picture` to `next_picture`, a live 1280x720 picture takes about 1.5 ms on a Core i5-7500 with Linux, 2.6 ms on the same machine with Windows, and 23 ms on a phone with a Snapdragon 680, which plays 60 per second.

---

## net

TCP connections, TCP servers, and UDP datagrams. `TcpConn` (one TCP connection), `TcpServer` (a listening TCP port), and `UdpSocket` (a UDP port) are distinct types, separate from `File`. It does not build for WebAssembly (see [WebAssembly](Reference.md#webassembly)).

#### TCP connections and servers

- `open_tcp_server(host: &strview, port: u16) -> TcpServer|NetError`: listens on `port` at `host`: `"0.0.0.0"` binds all IPv4 interfaces, `"127.0.0.1"` binds loopback only, and `"::"` binds all IPv6 interfaces. A hostname binds its first resolved address. Port `0` lets the OS pick an ephemeral port; read it with `local_port(server)`. From then on the system accepts clients and queues them until the program takes them.
- `wait_conn(server: TcpServer) -> TcpConn|NetError`: takes the next client's connection from the queue, waiting for one if the queue is empty. Flushes pending file output before waiting.
- `poll_conn(server: TcpServer) -> TcpConn?|NetError`: takes the next client's connection without waiting, or returns `null` if the queue is empty.
- `connect_tcp(host: &strview, port: u16) -> TcpConn|NetError`: opens a TCP connection to a hostname or IP address, trying each resolved address until one succeeds (`cannot connect to example.com:80: Connection refused`).
- `c.peer`: the remote [Address](#udp) of a `TcpConn` (the address `connect_tcp` reached or `wait_conn` received); prints as `127.0.0.1:52144`.
- `local_port(s: TcpServer) -> u16`: the port `s` is listening on.
- `close(s: TcpServer)`: stops listening; the connections already taken stay open (`with server:` calls `close` automatically).
- `set_timeout(c: TcpConn, seconds: f64)`: sets receive and send timeouts on `c`. Exceeding the timeout returns a `NetError` with code `TIMED_OUT`. `0.0` (or less), `inf`, or any value of `1000000.0` seconds or more waits forever (the default for new sockets).
- `send(c: TcpConn, data: &bytesview) -> NetError?`: sends `data` at once. Sending to a peer that has closed returns `NetError` rather than terminating the program. When several threads send on the same connection, their data can mix; guard it with a [Lock](#threads).
- `receive(c: TcpConn) -> &bytesview|null|NetError`: waits until some bytes arrive and returns them (**temporary**), or `null` once the peer has closed. Flushes pending file output before waiting. TCP keeps the bytes in order but not where each `send` began or ended: one `receive` can return part of a `send` or several of them together, so programs mark where their messages end, with a length first or a closing byte.
- `close(c: TcpConn)` (and `with c:`): closes the connection; the peer's `receive` then returns `null`.

On Windows, `net` initializes Winsock automatically.

```flag
use net

func main():
    c := connect_tcp("example.com", 80)
    if c is NetError:
        eprint(c)
        return
    with c:
        _ = send(c, "HEAD / HTTP/1.0\r\nHost: example.com\r\n\r\n")
        with scratch():
            reply := receive(c)
            if reply is &bytesview:
                print(view(reply)) # HTTP/1.0 200 OK and the headers, or the first part of them
```

#### `NetError`

```flag
type error NetError:
    code: i32         # system error number (errno)
    action: &strview  # connect to, listen on, accept a connection, send to, receive from, receive, open UDP port, resolve
    address: &strview # host:port, the host for find_address, the port for open_udp, empty when it is unknown
```

`NetError` formats like `FsError`. DNS lookup failures in `connect_tcp`, `open_tcp_server`, or `find_address` carry a negative `getaddrinfo` code; on Windows, error codes are negated Winsock codes. `TIMED_OUT` (defined in `core`) is the portable code for an expired timeout on every system and prints as `cannot receive from 127.0.0.1:52144: timed out`.

### UDP

A `UdpSocket` sends and receives datagrams, each one whole or not at all, over IPv6 with IPv4 mapping enabled, so one socket communicates with both IPv4 and IPv6 peers.

- `open_udp(port: u16) -> UdpSocket|NetError`: binds `port` on all interfaces (`0` lets the OS pick a free port).
- `find_address(host: &strview, port: u16) -> Address|NetError`: resolves a hostname or literal IP (`127.0.0.1`, `::1`) to its first `Address`.
- `send(u: UdpSocket, to: Address, data: &bytesview) -> NetError?`: sends `data` as one datagram (up to 65507 bytes).
- `receive(u: UdpSocket) -> (Address, &bytesview)|NetError`: flushes pending file output, waits for the next datagram, and returns the sender's `Address` and the payload (**temporary**), which can be empty.
- `local_port(s: UdpSocket) -> u16`, `set_timeout(s: UdpSocket, seconds: f64)`, and `close(s: UdpSocket)` (and `with u:`): behave like their TCP counterparts.

`Address` has `ip: array[u8, 16]` (IPv4 addresses are stored as `::ffff:a.b.c.d`) and `port: u16`. It supports `==`, works as a map key, and prints as `127.0.0.1:5000` or `[::1]:5000`.

```flag
use net

func main():
    u := open_udp(5000)
    if u is NetError:
        eprint(u)
        return
    while true:
        with scratch():
            datagram := receive(u)
            if datagram is NetError:
                continue
            sender, data := datagram
            _ = send(u, sender, data) # echo each datagram back to its sender
```

### Waiting for many

- `ready(waiting: &listview[$T], seconds: f64 = 0.0) -> &listview[i64]` (where `@can_assign(TcpConn|TcpServer|UdpSocket, $T)`): waits up to `seconds` until at least one entry is ready without blocking (bytes or the end on a `TcpConn`, a client in the queue of a `TcpServer`, or a datagram on a `UdpSocket`), returning the ready indices (**temporary**). `0.0` polls immediately; a negative value waits indefinitely. Elements can be any single type or union of `TcpConn`, `TcpServer`, and `UdpSocket`.
- `ready(x: $T, seconds: f64 = 0.0) -> bool` (where `@can_assign(TcpConn|TcpServer|UdpSocket, $T)`): same for a single connection, server, or UDP socket.

```flag
use net

func serve(server: TcpServer):
    waiting: &list[TcpConn|TcpServer] = heap([])
    defer free(waiting)
    append(waiting, server)
    while true:
        with scratch():
            for i in ready(waiting, -1.0):
                one := waiting[i]
                switch one:
                case TcpServer:
                    client := wait_conn(one)
                    if client is TcpConn:
                        append(waiting, client)
                case TcpConn:
                    data := receive(one)
                    if data is &bytesview:
                        print(view(data))
```

---

## math

Links the C math library (`-lm`). On WebAssembly, `sqrt`, `floor`, `ceil`, and `trunc` are WebAssembly instructions and the remaining functions are fdlibm's algorithms written in Flag, so `math` needs nothing from the host.

#### Constants

- `PI`, `TAU`, and `E`: constants of `math` (in a file that uses `math` without an alias, a variable cannot take these names). Infinity is the language literal `inf`.

#### Functions

Each function comes in both `f64` (direct C math calls) and `f32` (returning `f32`) overloads. Angles are in radians, `log` is the natural logarithm, and `round` rounds halfway cases away from zero.

| Category | Functions |
|---|---|
| One argument (`f64 -> f64`, `f32 -> f32`) | `sqrt`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `exp`, `log`, `log2`, `log10`, `floor`, `ceil`, `round`, `trunc` |
| Two arguments (`(f64, f64) -> f64`, `(f32, f32) -> f32`) | `atan2(y, x)`, `pow(x, y)`, `hypot(x, y)`, `fmod(x, y)` |

`min`, `max`, `clamp`, `abs`, and `lerp` live in [core](#numbers). `sqrt` on a `simd` is built into the language (see [simd](#simd)) and can also be called as `math.sqrt`.

### Random numbers

`math` provides a single program-wide splitmix64 pseudo-random sequence stored in an `atomic[u64]`. Every run starts from the same state until you call `seed`, and it is **not** suitable for cryptographic secrets (use `random_bytes` in [os](#random-bytes) instead).

All threads share the generator via atomic `add` (lock-free), so no two threads draw the same step and a `seed` in `main` affects all threads. With a fixed seed, the sequence is reproducible, though which thread receives each value depends on scheduling.

- `seed(n: u64)`: resets the sequence to `n` for all threads. To vary by run, seed from the clock: `seed(u64(now() * 1000000.0))` (with `now` from `os`).
- `random() -> f64`: uniform float in `[0.0, 1.0)`.
- `random(low: i64, high: i64) -> i64`: an integer from `low` to `high`, both included, in either order.

---

## utf8

- `first_code(s: &strview) -> u32|null`: Unicode code point of the first character (`first_code("é")` is `233`), or `null` if `s` is empty or starts with invalid UTF-8.
- `count_chars(s: &strview) -> i64`: number of characters, matching the iteration count of `for c in s`.
- `valid_utf8(s: &strview) -> bool`: `true` if the entire text is valid UTF-8 (no invalid standalone bytes in `for c in s`).

Iterate characters with `for c in text`, and encode code points with `add_char` in [core](#text).


---

## font

Reads TrueType (`.ttf`) and OpenType (`.otf`) fonts and renders glyphs to antialiased 8-bit coverage bitmaps for glyph atlases.

```flag
use font

FONT = @embed("fonts/sans.otf")

func main():
    f := decode_font(FONT)
    if f is FontError:
        eprint(f)
        return
    defer free(f)
    scale := scale_for(f, 16.0)
    ascent, descent, gap := metrics(f, scale)
    bitmap: &list[u8] = heap([])
    defer free(bitmap)
    a := glyph_of(f, 'A')
    g := render_glyph(f, a, scale, bitmap) # appends g.width * g.height bytes to bitmap
    print(g, " ", kerning(f, a, glyph_of(f, 'V'), scale))
```

Supported tables: `head`, `hhea`, `maxp`, `hmtx`, `cmap` (formats 4 and 12, preferring Unicode subtables, then format 12), `kern` (the first format 0 subtable when it holds horizontal pairs), and outlines from either format:

- **TrueType**: `loca` (short and long) and `glyf` (simple glyphs, and composite glyphs with offsets, scales, and 2x2 matrices). Composite components positioned by point numbers instead of offsets are placed at zero offset.
- **OpenType (`CFF `)**: Type 2 charstrings with subroutines, and CID-keyed fonts. Does not read arithmetic operators, two-glyph `endchar` accents, or `FontMatrix` (assumed to agree with `head`).

`GPOS` kerning, hinting, `CFF2`, and font collections (`.ttc`) are not read.

#### Loading and freeing

- `decode_font(data: &bytesview) -> Font|FontError`: validates the tables it reads and keeps its own copy of `data`, so `data` can be freed afterward. Fails with `FontError` for truncated files, or missing, short, or inconsistent tables. A glyph with a damaged outline renders from the bytes present without reading past the end.
- `free(f: Font)`: frees the font's copy of `data`.

#### Metrics and glyphs

- `scale_for(f: Font, pixels: f32) -> f32`: returns the scale at which ascent minus descent is `pixels` tall.
- `metrics(f: Font, scale: f32) -> (f32, f32, f32)`: returns ascent, descent (negative), and line gap in pixels. The next line starts `ascent - descent + gap` lower.
- `glyph_of(f: Font, code: u32) -> i32`: returns the glyph index for a Unicode code point, or `0` (the missing-glyph box) if absent.
- `kerning(f: Font, left: i32, right: i32, scale: f32) -> f32`: returns the pixel adjustment to add to the advance of `left` before `right`, or `0.0` without a `kern` table or matching pair.

#### Rendering

- `render_glyph(f: Font, glyph: i32, scale: f32, into: *&list[u8]) -> Glyph`: appends `width * height` coverage bytes (`0` to `255`, rows top to bottom) to `into`. Curves are flattened within 1/32 pixel, and each pixel receives the exact area covered by the outline under the nonzero winding rule. A glyph without an outline (such as a space) returns width and height `0` with only its advance; an out-of-range glyph index returns a zeroed `Glyph`. A glyph larger than 4096 pixels on either side, or whose flattened outline reaches 2^18 edges or exceeds 2^24 pixels in length, renders without an outline (keeping its advance).

```flag
type Glyph:
    width: i32
    height: i32
    left: i32 # from the pen to the left edge of the bitmap, in pixels
    top: i32 # from the baseline up to the top row of the bitmap, in pixels (rows go down)
    advance: f32 # how far the pen moves, in pixels
```

To draw a glyph with the pen at `(x, y)` on the baseline, place its bitmap's top-left corner at `(x + left, y - top)`, then move the pen by `advance` plus the kerning with the next glyph. Rendering the 95 printable ASCII glyphs of DejaVu Sans takes about 0.5 ms at 16 pixels and under 2 ms at 64 pixels.

#### `FontError`

```flag
type error FontError:
    reason: &strview
```

Printing a `FontError` shows its reason, for example `cannot read font; table glyf ends inside glyph 41`. A reason that names a table or a number is **temporary**.

---

## bitset

Fixed-size sets of non-negative integers stored as one bit per element.

```flag
use bitset

func main():
    seen: BitSet[128]
    seen[3] = true
    seen[70] = true
    for n in seen:
        print(n)
```

`BitSet[$$size]` holds integers from `0` to `size - 1`, one bit each, in `(size + 63) / 64` 64-bit words.

- `b[i] -> bool` and `b[i] = on`: tests, adds (`true`), or removes (`false`) `i`. `i` may be any integer type; a negative value or one at or above `size` aborts the program.
- `a or b` (union), `a and b` (intersection), `a - b` (difference: in `a` but not `b`), `a xor b` (symmetric difference), and `not b` (complement: the integers below `size` that are not in `b`).
- `a == b` and `a != b`: equality comparison.
- `empty(b: *BitSet[$$size]) -> bool`: `true` if the set has no elements.
- `count(b: *BitSet[$$size]) -> i64`: number of elements.
- `for n in b`: yields the elements (`i64`) in ascending order. `print` formats as `{3, 70}`.

---

## ring

A `&ring[$T]` is a growable circular buffer (deque) that pushes and pops at both ends in O(1) without shifting elements. Rings always allocate on the heap (arenas do not create rings).

```flag
use ring

func main():
    q := ring(i32)
    defer free(q)
    append(q, 1)
    append(q, 2)
    prepend(q, 0)
    print(take(q), " ", q) # 0 [1, 2]
```

- `ring(kind: type $T) -> &ring[$T]`: creates an empty ring (**yours**).
- `append(r: *&ring[$T], v: $T)`: adds `v` to the back.
- `prepend(r: *&ring[$T], v: $T)`: adds `v` to the front.
- `pop(r: *&ring[$T]) -> $T|null`: removes and returns the last element, or `null` if empty.
- `take(r: *&ring[$T]) -> $T|null`: removes and returns the first element, or `null` if empty.
- `clear(r: *&ring[$T])`: removes all elements while keeping allocated capacity.
- `free(r: *&ring[$T])`: releases the ring's memory and leaves it empty.
- `r[i]`: element `i` from the front (readable and assignable); negative or out-of-range indices abort the program.
- `for v in r`: iterates from front to back; `print` formats as `[1, 2]`.

---

## gpudraw

Immediate-mode 2D drawing on the GPU for games and app interfaces, using Vulkan on Linux and Android, Direct3D 11 on Windows, and Metal on macOS. It draws on a window opened with [window](#window), and the program draws each frame from scratch.

```flag
use gpudraw
use window

func main():
    w := open_window("Flag", 800, 450)
    if w is WindowError:
        eprint(w)
        return
    defer close(w)
    s := open_gpu_screen(w)
    if s is DrawError:
        eprint(s)
        return
    defer close_gpu_screen(s)
    font := default_font(s, 20.0)
    x := 400.0
    while frame(s):
        if key_down(s, KeyArrowRight):
            x += 300.0 * frame_time(s)
        clear(s, WHITE)
        fill_circle(s, x, 225.0, 20.0, RED)
        draw_text(s, font, "the right arrow moves the ball", 10.0, 10.0, GRAY)
```

Positions and sizes are `f64` pixels from the top-left corner. On Linux and Android, `gpudraw` requires Vulkan 1.1 and loads it when the GPU screen opens; without it, the program still starts and `open_gpu_screen` returns `DrawError`.

#### The GPU screen

- `open_gpu_screen(w: Window) -> GpuScreen|DrawError`: sets up the GPU for drawing on a window opened with `open_window`. Opening the window first shows its color at once while `open_gpu_screen` connects to the GPU, which can take a few hundred milliseconds.
- `close_gpu_screen(s: GpuScreen)`: frees what the GPU screen created and leaves the window open. Close the GPU screen before closing the window; a window may take another after one closes.
- `frame(s: GpuScreen, wait: bool = false, limit: f64 = 0.0) -> bool`: presents the frame drawn since the last call, reads the window's pending events, and starts the next frame; returns `false` once the user closes the window, and in every call after that. With `wait = true`, sleeps until an event arrives so programs that redraw only on input use no CPU while waiting. When nothing was drawn since the last call, `wait = true` presents nothing and the window keeps what it showed, while `wait = false` presents a black frame. A `limit` above `0.0` caps frames per second: `frame` sleeps until the next frame is due, without catching up after late frames. At `0.0` or less, the display sets the pace. While the window shows nothing (minimized, or behind another app), there is no display to set it, so `frame` returns 20 times per second; on Android it returns only when an event arrives, so an app behind others rests. While a GPU screen is open, read events through `events(s)` and the input functions instead of `poll` or `wait`.
- `keep_open(s: GpuScreen)`: goes on after the user asked to close the window, so `frame` returns `true` again. The frame in which `frame` returned `false` still draws, so a program can ask about unsaved work.
- `frame_time(s: GpuScreen) -> f64`: seconds elapsed since the previous frame.
- `size(s: GpuScreen) -> (i32, i32)` and `scale(s: GpuScreen) -> f64`: window drawing area and display scale (see [window](#window)).
- `read_screen(s: GpuScreen) -> Image`: reads the window pixels drawn so far in the current frame (**yours**), matching `read_target` for the same drawing with opaque alpha. Returns black when no frame is active (before the first frame or while the window is minimized). Waits for the GPU, so use it to save or inspect a frame, not every frame.
- `events(s: GpuScreen) -> &listview[Event]`: returns every event received since the previous frame in order (a **view**, valid until the next `frame` or `close_gpu_screen`).

Each frame starts cleared to black. Calling `clear(s: GpuScreen, color: Color)` before drawing sets the starting color; calling it later paints the color over the whole target, blended like any shape and inside the current clip.

```flag
type error DrawError:
    reason: &strview
```

Printing a `DrawError` shows its reason. A reason that names a file or an error code is **temporary**.

#### Input

Keyboard and mouse state in the current frame, updated from [window](#window) events:

- `key_down(s: GpuScreen, key: Key) -> bool`: returns `true` while the key is held; `key_pressed` and `key_released` report whether it went down or up since the previous frame. The repeats of a held key do not count as presses. When the window loses the focus, `gpudraw` releases every key and mouse button held, because their releases go to another window.
- `mouse(s: GpuScreen) -> (f64, f64)` and `mouse_delta(s: GpuScreen) -> (f64, f64)`: return the pointer position and how far it moved since the previous frame.
- `mouse_down(s: GpuScreen, button: Button) -> bool`: returns `true` while the button is held, with `mouse_pressed` and `mouse_released` for changes since the previous frame.
- `wheel(s: GpuScreen) -> (f64, f64)`: returns how far the wheel scrolled since the previous frame.
- `typed(s: GpuScreen) -> u32?`: returns the next character typed in this frame, or `null`.

#### Colors

`Color` is defined in [window](#window):

```flag
type Color:
    r: u8
    g: u8
    b: u8
    a: u8
```

Constants: `BLACK`, `WHITE`, `GRAY`, `RED`, `GREEN`, `BLUE`, `YELLOW`, `ORANGE`, `PURPLE`, and `TRANSPARENT`.

- `color_from_hsv(hue: f64, saturation: f64, value: f64) -> Color`: returns an opaque color from `hue` in degrees (wrapping around 360) and `saturation` and `value` from `0.0` to `1.0`.
- `fade(color: Color, opacity: f64) -> Color`: returns `color` with its alpha multiplied by `opacity`, from `0.0` (transparent) to `1.0` (unchanged).

#### Shapes

Every shape has smooth edges at any size, including through a rotated or zoomed camera; rounded corners, borders, and shadows cost the same as a plain rectangle. Only the edges of a texture drawn rotated stay hard, so adjacent rotated textures meet with no seam; add a 1-pixel transparent border to a smooth texture if you want soft edges. Two shapes that share a slanted edge show a faint line along it because each fades over a pixel, so draw a mesh of triangles as one polygon where possible.

- `fill_rect(s, x, y, width, height, color, rotation: f64 = 0.0, around: Point? = null)` and `stroke_rect(s, x, y, width, height, thickness, color)`: filled or outlined rectangle; a stroke is drawn inside the rectangle with that thickness. A filled rectangle rotates by `rotation` degrees around `around`, or around its center if `null`.
- `fill_round_rect(s, x, y, width, height, radius, color)` and `stroke_round_rect(s, x, y, width, height, radius, thickness, color)`: filled or outlined rounded rectangle.
- `shadow(s, x, y, width, height, radius, blur, color)`: blurred shadow of a rounded rectangle, fading from `blur` pixels inside its edge to `blur` pixels outside it.
- `fill_circle(s, x, y, radius, color)` and `stroke_circle(s, x, y, radius, thickness, color)`: filled or outlined circle.
- `line(s, x1, y1, x2, y2, thickness, color)`: line with round ends.
- `fill_triangle(s, x1, y1, x2, y2, x3, y3, color)` and `fill_polygon(s, points: &listview[Point], color)`: filled triangle or convex polygon.

```flag
type Point:
    x: f64
    y: f64
```

- `gradient_rect(s, x, y, width, height, top_left, top_right, bottom_right, bottom_left)`: rectangle interpolating colors across its four corners.
- `gradient_round_rect(s, x, y, width, height, radius, top_left, top_right, bottom_right, bottom_left)`: the same with rounded corners.
- `fill_arc(s, x, y, inner, outer, start, end, color)`: piece of a ring from `start` to `end` degrees clockwise from the right; `inner = 0.0` draws a slice.

#### Textures

```flag
type Texture:
    slot: i32
    width: i32
    height: i32

type VideoTexture:
    texture: Texture

type Rect:
    x: f64
    y: f64
    width: f64
    height: f64
```

- `load_texture(s: GpuScreen, path: &strview, smooth: bool = true) -> Texture|DrawError`: loads a PNG file as a texture (see [image](#image)). `smooth` blends pixels when scaled up or down; `false` keeps them sharp for pixel art.
- `texture_from_image(s: GpuScreen, image: Image, smooth: bool = true) -> Texture` and `texture_from_pixels(s: GpuScreen, width: i32, height: i32, pixels: &listview[u8], smooth: bool = true) -> Texture`: creates a texture from 8-bit RGBA pixels, rows top to bottom.
- `update_texture(s: GpuScreen, texture: Texture, pixels: &listview[u8])`: replaces all pixels of the texture. What the frame drew with it before the call keeps the old pixels; what it draws after uses the new ones. Use it only on textures created with `load_texture`, `texture_from_image`, or `texture_from_pixels`, not on a target's `texture`.
- `update_texture(s: GpuScreen, v: *VideoTexture, p: VideoPicture)`: puts a picture of a [video](#video) in `v.texture`, converting its colors on the GPU. Start with `VideoTexture{}`: the first picture creates the texture, and one of another size creates it again. Call it after `frame`, as the functions that draw: while the window shows nothing, it does nothing.
- `set_smooth(s: GpuScreen, texture: Texture, smooth: bool)`: changes whether `texture` blends pixels when scaled. Also works on a target's `texture`, for example to scale up a low-resolution target sharply.
- `free_texture(s: GpuScreen, texture: Texture)`: frees the texture. It also takes a `VideoTexture`.
- `draw_texture(s, texture, x, y, tint)`: draws the whole texture at its size, multiplied by `tint` (`WHITE` leaves it unchanged).
- `draw_texture_part(s, texture, source: Rect, dest: Rect, rotation, tint, around: Point? = null)`: draws the `source` pixels of the texture stretched into `dest`, rotated by `rotation` degrees around `around`, or around the center of `dest` if `null`.

`Texture{}` draws nothing, so a video needs no check before its first picture.

Smooth textures generate mipmaps so they do not shimmer when scaled down; sharp textures do not. Mipmaps use a third more GPU memory and take time to build on upload (about 5 ms for 1920x1080 opaque pixels, longer for odd dimensions or mixed alpha). When sub-rectangles of one texture are drawn much smaller, neighboring pixels bleed across their edges, so leave empty space between them.

#### Geometry

`Point` and `Rect` work in any shared coordinate space, such as world or screen coordinates:

- `overlap(a: Rect, b: Rect) -> Rect?`: returns the overlapping area of two rectangles, or `null` if they do not overlap.
- `contains(r: Rect, p: Point) -> bool`: returns `true` if `p` is inside `r`. The right and bottom edges are excluded, so a point belongs to at most one of two adjacent rectangles.
- `distance(a: Point, b: Point) -> f64` and `distance(p: Point, r: Rect) -> f64`: return the distance between two points, or from a point to a rectangle (`0.0` if inside).

```flag
use gpudraw

func main():
    ball := Point{30.0, 12.0}
    wall := Rect{40.0, 0.0, 10.0, 50.0}
    print(distance(ball, wall) <= 12.0) # true: a circle of radius 12 touches the rectangle
    print(distance(ball, Point{30.0, 40.0}) <= 12.0 + 8.0) # false: nor does it touch one of radius 8 there
    print(overlap(wall, Rect{45.0, 40.0, 20.0, 20.0})) # Rect{x = 45.0, y = 40.0, width = 5.0, height = 10.0}
```

#### Text

- `default_font(s: GpuScreen, size: f64) -> GpuFont`: returns the bundled DejaVu Sans font (`gpudraw` includes it). `size` is in pixels, from the top of the tallest letter to the bottom of the lowest.
- `load_font(s: GpuScreen, path: &strview, size: f64) -> GpuFont|DrawError` and `font_from_bytes(s: GpuScreen, data: &bytesview, size: f64) -> GpuFont|DrawError`: loads a TrueType or OpenType font (see [font](#font)). Glyphs 1024 pixels or larger on either side are not drawn.
- `draw_text(s, font, text, x, y, color)`: draws text with the top-left corner of the first line at `x`, `y`; newlines start new lines. Without a camera, each letter lands on whole pixels, so text stays sharp at any `x` and `y`.
- `measure_text(s: GpuScreen, font: GpuFont, text: &strview) -> (f64, f64)`: returns the width of the widest line and the total height of all lines.
- `line_height(s: GpuScreen, font: GpuFont) -> f64`: returns the height from one line to the next.

Each character is rendered the first time it is drawn or measured, at its pixel size, so text stays sharp on any display; on a double-density display, request twice the size.

#### Targets, clips, and the camera

- `new_target(s: GpuScreen, width: i32, height: i32) -> Target`: creates a texture to draw into (draw it via its `texture` field).
- `begin_target(s: GpuScreen, target: Target)` and `end_target(s: GpuScreen)`: redirects drawing into the target between the two calls, clearing it to transparent each time.
- `read_target(s: GpuScreen, target: Target) -> Image`: reads the target's pixels (**yours**), for saving with `encode_png` or testing.
- `free_target(s: GpuScreen, target: Target)`: frees the target.
- `push_clip(s, x, y, width, height)` and `pop_clip(s)`: restricts drawing to the rectangle, intersected with any enclosing clip, until `pop_clip`. The rectangle is in pixels of the target; the camera does not move it.
- `set_camera(s: GpuScreen, camera: Camera)` and `reset_camera(s: GpuScreen)`: draws through a 2D camera that moves, rotates, and zooms the world, or resets it.

```flag
type Camera:
    x: f64 # the point of the world in the middle of the view
    y: f64
    offset_x: f64 # where that point goes on the screen
    offset_y: f64
    rotation: f64 # degrees
    zoom: f64 = 1.0
```

---

## window

Opens a window and reads keyboard, mouse, touch, and window events through one API on Linux (X11), Windows, macOS, and Android. It does not draw; pass its native handles (see `native`) to a GPU API such as `vulkan`, `d3d11`, or `metal` (see [System and GPU bindings](#system-and-gpu-bindings)).

```flag
use window

func main():
    w := open_window("Flag", 640, 480)
    if w is WindowError:
        eprint(w)
        return
    defer close(w)
    while true:
        e := wait(w)
        if e is Closed or e is KeyDown and e.key == KeyEscape:
            return
        if e is Resized:
            print("drawing area of ", e.width, "x", e.height, " pixels")
```

All sizes and positions are in pixels on every system. `scale` returns the number of pixels per system point (`2.0` on a Retina display or at 200% scaling on Windows).

#### Opening and closing

- `open_window(title: &strview, width: i32, height: i32, bar: bool = true, color: Color = Color{0, 0, 0, 255}, resizable: bool = true, shown: bool = true) -> Window|WindowError`: opens a window with a `width` by `height` pixel drawing area. `bar = false` opens it without the system title bar and borders, so the drawing area takes the whole window and the program draws its own bar. `color` fills the window from the moment it appears until the program draws on it (its alpha is ignored). `resizable = false` fixes the window size so the user cannot resize it and `maximize` does nothing; only `set_size` and `set_fullscreen` change it. `shown = false` opens it hidden, so you can place it before the user sees it. Fails when no display is available (for example, when X11 is not installed or no X server is available at `DISPLAY`).
- `show(w: Window)`: puts a window opened with `shown = false` on the screen, at the `set_position` and `set_size` given before, and maximized if you called `maximize`. On Linux, the window manager has the last word on the position. Call `set_fullscreen` after `show`.
- `close(w: Window)`: closes the window and frees its resources.

On Windows a new window appears at once, without the system's quarter-second fade, which hides what the program draws while it lasts.

```flag
# opens the window where the user left it
w := try open_window("Notes", 800, 600, shown = false)
set_position(w, saved.x, saved.y)
if saved.maximized:
    maximize(w)
show(w)
```

```flag
type Color:
    r: u8
    g: u8
    b: u8
    a: u8

type error WindowError:
    reason: &strview
```

A window opened with `bar = false` still resizes from its edges, unless `resizable = false`. On Linux and Windows, the outer 6 pixels times `scale` of the drawing area belong to the resize borders, where a press does not arrive as `MouseDown` (on Linux, the left button only; on Windows, no mouse events arrive there), except while the window is maximized or fullscreen. On Windows it keeps its shadow and snapping by dragging to the screen edges, and maximizes to the area without the taskbar; Windows 11 does not show its snap layout menu over the program's own maximize button. On macOS it has square corners and no traffic-light buttons, and macOS itself resizes it, so a press that resizes does not arrive as `MouseDown` either.

#### Events

- `poll(w: Window) -> Event?`: returns the next pending event without blocking, or `null` when none is waiting. Call it in a loop each frame until it returns `null`. While the user moves or resizes the window, the program keeps running on Linux and Windows; on macOS, `poll` and `wait` return only when the button is released.
- `wait(w: Window) -> Event`: blocks until the next event arrives and returns it. Use this in programs that redraw only when something happens.
- `wait_for(w: Window, seconds: f64) -> Event?`: like `wait`, but returns `null` when no event arrives in that time.
- `wake(w: Window)`: may be called from any thread to wake a thread waiting in `wait` or `wait_for` with a `Woken` event. The window must stay open while other threads may call `wake`.

`Event` is `Closed|Resized|Focus|KeyDown|KeyUp|Typed|MouseMoved|MouseDown|MouseUp|Scrolled|TouchDown|TouchMoved|TouchUp|Woken`:

| Event | Fields | When |
|---|---|---|
| `Closed` | | The user asked to close the window. It stays open until you call `close`, so the program can ask about unsaved work first. It also comes when Windows shuts down or logs off, which leaves about five seconds to save, and when macOS quits the program, from the Dock or to shut down. |
| `Resized` | `width: i32`, `height: i32` | The drawing area changed size, in pixels. |
| `Focus` | `on: bool` | The window gained or lost keyboard focus. |
| `KeyDown` | `key: Key`, `repeat: bool`, `mods: Mods` | A key was pressed. `repeat` is `true` for key repeats while the key is held. |
| `KeyUp` | `key: Key`, `mods: Mods` | A key was released. |
| `Typed` | `code: u32` | A character was typed (its Unicode code point, after keyboard layout and dead-key processing). Keys pressed with Control, or with Alt on Linux and Windows, send no `Typed`. Use this for text input; use `KeyDown` for actions. |
| `MouseMoved` | `x: f64`, `y: f64` | The pointer moved, in pixels from the top-left corner of the drawing area. One final event arrives when the pointer leaves the drawing area, with its exit coordinates. |
| `MouseDown`, `MouseUp` | `button: Button`, `x: f64`, `y: f64`, `mods: Mods` | A mouse button was pressed or released. |
| `Scrolled` | `x: f64`, `y: f64` | The mouse wheel or trackpad scrolled. One wheel notch is `1.0`; positive `y` scrolls up and positive `x` scrolls left. |
| `TouchDown`, `TouchMoved`, `TouchUp` | `finger: i32`, `x: f64`, `y: f64`, and `cancelled: bool` in `TouchUp` | A finger touched the screen, moved, or left it (Android only). Fingers are numbered from 0, and a number is free again after its `TouchUp`. `cancelled` is `true` when the system took the finger for a gesture of its own, so the program should undo what the touch started. |
| `Woken` | | Sent by `wake`. On Android it also arrives when a [sensor](#on-android) has readings. On Linux it also arrives when the window must be drawn again, as when it appears or another window stops covering it. |

`Mods` reports which modifier keys were held: `shift`, `control`, `alt`, and `super` (Windows or Command), all `bool`. The AltGr key arrives as `KeyRightAlt` and sets neither `control` nor `alt` on Windows, so typing with it does not trigger shortcuts.

`Key` identifies keys by physical position on a US keyboard regardless of layout (the key right of Tab is `KeyQ` on a French layout too). Its variants are `KeyA` to `KeyZ`, `Key0` to `Key9`, `KeyF1` to `KeyF12`, `KeySpace`, `KeyApostrophe`, `KeyComma`, `KeyMinus`, `KeyPeriod`, `KeySlash`, `KeySemicolon`, `KeyEqual`, `KeyLeftBracket`, `KeyBackslash`, `KeyRightBracket`, `KeyGrave`, `KeyEscape`, `KeyEnter`, `KeyTab`, `KeyBackspace`, `KeyInsert`, `KeyDelete`, `KeyCapsLock`, `KeyMenu`, `KeyArrowRight`, `KeyArrowLeft`, `KeyArrowDown`, `KeyArrowUp`, `KeyPageUp`, `KeyPageDown`, `KeyHome`, `KeyEnd`, `KeyLeftShift`, `KeyLeftControl`, `KeyLeftAlt`, `KeyLeftSuper`, `KeyRightShift`, `KeyRightControl`, `KeyRightAlt`, `KeyRightSuper`, and `KeyUnknown` for any other key.

`Button` is `MouseLeft|MouseRight|MouseMiddle`.

#### The window

- `size(w: Window) -> (i32, i32)`: width and height of the drawing area, in pixels.
- `scale(w: Window) -> f64`: pixels per system point.
- `position(w: Window) -> (i32, i32)` and `set_position(w: Window, x: i32, y: i32)`: top-left corner of the drawing area, in pixels from the top-left corner of the first screen. On Linux some window managers place a window that has a bar off by the size of that bar.
- `set_title(w: Window, title: &strview)`: sets the window title.
- `set_size(w: Window, width: i32, height: i32)`: resizes the drawing area, in pixels. Its top left corner stays in place.
- `set_min_size(w: Window, width: i32, height: i32)`: sets the minimum drawing area size in pixels, enforced for both user resizing and `set_size`. If the window is already smaller, it keeps its current size until the next resize. Does nothing when `resizable = false`.
- `minimize(w: Window)`, `maximize(w: Window)`, `restore(w: Window)`, `minimized(w: Window) -> bool`, and `maximized(w: Window) -> bool`: minimizes, maximizes, restores (undoing minimize or maximize), or reports whether the window is minimized or maximized. On Linux these are requests to the window manager and take effect later, when its events are read by `poll` or `wait`; `Resized` arrives when the drawing area changes.
- `drag(w: Window)`: call on a `MouseDown` of the left button (for example over the program's own bar) to move the window with the pointer until the button is released. The system takes the release, so `drag` itself delivers a `MouseUp` event.
- `set_fullscreen(w: Window, on: bool)`: enters or exits fullscreen mode.
- `safe_area(w: Window) -> (i32, i32, i32, i32)`: the `x`, `y`, width, and height, in pixels, of the part of the drawing area that the system leaves free. On Android, its bars, the camera, and the on-screen keyboard cover the rest; on other systems it is the whole drawing area. A `Woken` event arrives when it changes.
- `show_keyboard(w: Window, on: bool)`: shows or hides the on-screen keyboard on Android, whose text arrives as `Typed`, plus `KeyDown` and `KeyUp` for Backspace and Enter. Call it with `true` again when the cursor moves to other text, so the keyboard forgets the word it was completing. Does nothing on other systems.
- `hovered(w: Window) -> bool`: returns `true` when the pointer is over an uncovered part of the drawing area. Returns `false` on Linux while the window manager moves or resizes the window.
- `set_cursor(w: Window, shape: CursorShape)`: sets the pointer cursor over the window. `CursorShape` is `CursorArrow|CursorText|CursorHand|CursorCrosshair|CursorResizeH|CursorResizeV|CursorResizeAll|CursorNotAllowed|CursorHidden`.

```flag
use window

func main():
    w := open_window("Custom Bar", 640, 480, bar = false, color = Color{30, 30, 36, 255})
    if w is WindowError:
        eprint(w)
        return
    defer close(w)
    while true:
        e := wait(w)
        if e is Closed or e is KeyDown and e.key == KeyEscape:
            return
        if e is MouseDown and e.button == MouseLeft and e.y < 32.0:
            drag(w)
```

#### Clipboard

- `clipboard(w: Window) -> &str`: returns the text on the system clipboard (**yours**), or empty text if it holds none.
- `set_clipboard(w: Window, text: &strview)`: copies `text` to the clipboard. On Linux, the window owns the clipboard text and serves it to other programs while you keep calling `poll` or `wait`.

#### On Android

A window exists only inside an app (see [apk](#apk)); in a program run from the command line, `open_window` returns `WindowError`. There is one window per app, and it takes the whole screen:

- `open_window` ignores its size, title, bar, and color. The functions that move, resize, minimize, or rename the window, and `set_cursor`, do nothing.
- The first finger is also the mouse: with finger 0, `MouseMoved`, `MouseDown`, and `MouseUp` of `MouseLeft` arrive next to the touch events, so a program made for a mouse works unchanged. A cancelled touch releases the button at `-1.0, -1.0`.
- `hovered` returns `true` while finger 0 touches the screen or a real mouse is over it.
- The Back button and gesture arrive as `Closed`.
- When the user goes to another app, `Resized` arrives with `0, 0` and `minimized` returns `true`. Android takes the drawing surface away then: finish what uses `native(w).surface` before asking for the next event ([gpudraw](#gpudraw) does this by itself). On return, `Resized` arrives with the new size. Android may end an app that waits behind others without telling it, so save when `Resized` brings `0, 0`.
- `java_env() -> *JNIEnv` returns what calls Java from the current thread (see the [`android`](#system-and-gpu-bindings) bindings), for what Android offers only there.
- `set_fullscreen` hides the bars of the system until the user swipes from the edge, draws beside the camera too, and keeps the screen on.

The sensors of the phone come through the [`android`](#system-and-gpu-bindings) bindings. A queue made with `ALooper_forThread()` in the thread of the window wakes `wait` and `wait_for` with a `Woken` event when it has readings. This prints how the phone is turned, as a quaternion, 200 times per second, and lets the sensor rest while the app is in the background:

```flag
use android
use window

func main():
    w := open_window("sensors", 0, 0)
    if w is WindowError:
        eprint(w)
        return
    defer close(w)
    manager := ASensorManager_getInstanceForPackage("com.example.sensors") # the id of the app
    queue := ASensorManager_createEventQueue(manager, ALooper_forThread(), 1, 0 as ALooper_callbackFunc, 0 as *byte)
    sensor := ASensorManager_getDefaultSensor(manager, ASENSOR_TYPE_GAME_ROTATION_VECTOR) # or ASENSOR_TYPE_GYROSCOPE, in radians per second
    while true:
        e := wait(w)
        if e is Closed:
            return
        if e is Resized:
            if e.width == 0:
                _ = ASensorEventQueue_disableSensor(queue, sensor)
            else:
                _ = ASensorEventQueue_registerSensor(queue, sensor, 5000, 0) # microseconds between readings
        reading: ASensorEvent
        while ASensorEventQueue_getEvents(queue, ptr(reading), 1) > 0:
            v := array[f32, 16](reading.u)
            print(v[0], " ", v[1], " ", v[2], " ", v[3])
```

An app that draws with [gpudraw](#gpudraw) needs no event: it reads the queue after each `frame`.

#### Native handles

- `native(w: Window) -> Native`: returns the OS handles for the window, for creating a GPU surface or calling system APIs directly. `Native`'s fields depend on the platform:

| System | Fields |
|---|---|
| Linux | `display: *x11.Display`, `window: x11.Window`, `xlib: *Xlib` |
| Windows | `hwnd: HWND`, `instance: HINSTANCE` |
| macOS | `window: *NSWindow`, `view: *NSView` |
| Android | `activity: *ANativeActivity`, `surface: *ANativeWindow` |

On Linux, `xlib` points to a struct whose `extern func` fields hold the Xlib functions that `window` loaded under their C names (for example, `n.xlib.XFlush(n.display)`). It includes only the functions `window` uses and stays valid until the window closes.

```flag
n := native(w) # on Linux, a Vulkan surface for the window
given := VkXlibSurfaceCreateInfoKHR{sType = VK_STRUCTURE_TYPE_XLIB_SURFACE_CREATE_INFO_KHR, dpy = n.display as *byte, window = n.window}
_ = vkCreateXlibSurfaceKHR(instance, given, 0 as *VkAllocationCallbacks, ptr(surface))
```

On Linux, `window` loads `libX11.so.6` when a window opens rather than linking it: a program starts without X11 (with `open_window` returning `WindowError`), and a program using `window` or `gpudraw` can be cross-compiled for Linux from a system with no `libX11`. Links `user32`, `kernel32`, `gdi32`, and `dwmapi` on Windows, and `libobjc` plus the `AppKit` and `Foundation` frameworks on macOS.

---

## gamepad

Reads game controllers and controls rumble through one API on Linux (evdev), Windows (XInput), macOS (GameController), and Android. Requires no window.

```flag
use gamepad
use os

func main():
    input := open_gamepad_input()
    if input is GamepadError:
        eprint(input)
        return
    defer close_gamepad_input(input)
    x := 0.0
    while true:
        update_gamepads(input)
        for pad in gamepads(input):
            if pad_pressed(pad, PadSouth):
                rumble(pad, 0.5, 0.5, 0.2)
            x += left_stick(pad).0 * 300.0 / 60.0
            if pad_released(pad, PadStart):
                print("moved to ", x)
                return
        sleep(1.0 / 60.0)
```

A `GamepadInput` finds the controllers as they connect and keeps their state between updates. Each input has its own pressed and released buttons, so a menu and a game that read through their own inputs never take presses from each other. A `Gamepad` is one controller seen by one input, so two inputs see the same controller as two different `Gamepad`s. The two are unique IDs that are never reused. Passing an unplugged `Gamepad`, or one of a closed input, is safe: all buttons read as up, sticks and triggers read as `0.0`, `pad_name` returns `""`, and `rumble` does nothing. Call all functions from a single thread (on macOS, the main thread).

```flag
type GamepadInput:
    id: i64

type Gamepad:
    id: i64

type error GamepadError:
    reason: &strview
```

- `open_gamepad_input() -> GamepadInput|GamepadError`: opens a new input that finds the gamepads connected now and those connected later. Returns `GamepadError` if the system cannot provide gamepad input (for example, when XInput is not installed on Windows, or outside of an app on Android).
- `close_gamepad_input(input: GamepadInput)`: stops the rumble started through `input` and releases its gamepads.
- `update_gamepads(input: GamepadInput)`: polls input events and detects newly connected or unplugged gamepads since the previous update of `input`. Call once per frame; all state returned by the functions below updates only here.
- `gamepads(input: GamepadInput) -> &listview[Gamepad]`: returns the connected gamepads of `input` in discovery order (**a view**, valid until the next `update_gamepads` or `close_gamepad_input` of `input`). An unplugged gamepad remains in the list for one update with `pad_connected` returning `false` and all held buttons marked released, so loops over `gamepads(input)` observe those releases.
- `pad_connected(pad: Gamepad) -> bool`: returns `false` starting on the update that detects `pad` was unplugged.
- `pad_name(pad: Gamepad) -> &strview`: returns the system device name (**temporary**), or `""` once unplugged. XInput does not report device names, so on Windows this is always `XInput gamepad`.

On `GamepadInput{}`, which never opened, or on an input that was closed, `gamepads` returns an empty list, and `update_gamepads` and `close_gamepad_input` do nothing.

#### Buttons

- `pad_down(pad: Gamepad, button: PadButton) -> bool`: returns `true` while `button` is held.
- `pad_pressed(pad: Gamepad, button: PadButton) -> bool` and `pad_released(pad: Gamepad, button: PadButton) -> bool`: report whether `button` went down or up since the previous update of the input of `pad`. On Linux, a tap shorter than one frame sets both to `true`; the other systems only sample state during `update_gamepads`.

`PadButton` names buttons by physical position regardless of their labels:

| Variant | Xbox | PlayStation | Nintendo |
|---|---|---|---|
| `PadSouth`, `PadEast`, `PadWest`, `PadNorth` | A, B, X, Y | Cross, Circle, Square, Triangle | B, A, Y, X |
| `PadUp`, `PadDown`, `PadLeft`, `PadRight` | directional pad | directional pad | directional pad |
| `PadLeftShoulder`, `PadRightShoulder` | LB, RB | L1, R1 | L, R |
| `PadLeftTrigger`, `PadRightTrigger` | LT, RT past half | L2, R2 past half | ZL, ZR |
| `PadLeftStick`, `PadRightStick` | stick pressed | L3, R3 | stick pressed |
| `PadSelect`, `PadStart` | View, Menu | Create (Share), Options | Minus, Plus |

The home/guide button (with the maker's logo) is not reported because the OS reserves it.

#### Sticks and triggers

- `left_stick(pad: Gamepad, dead: f64 = 0.2) -> (f64, f64)` and `right_stick(pad: Gamepad, dead: f64 = 0.2) -> (f64, f64)`: return `(x, y)` from `-1.0` to `1.0`, with positive `x` right and positive `y` down (matching screen coordinates). Deflections up to `dead` return `0.0, 0.0`; beyond `dead`, magnitude rescales smoothly from `0.0` to `1.0` without changing direction. Pass `dead = 0.0` to disable the dead zone.
- `left_trigger(pad: Gamepad, dead: f64 = 0.1) -> f64` and `right_trigger(pad: Gamepad, dead: f64 = 0.1) -> f64`: return `0.0` to `1.0` with the same rescaled dead zone. On controllers with digital triggers, the value is `0.0` or `1.0`.

#### Rumble

- `rumble(pad: Gamepad, low: f64, high: f64, seconds: f64)`: runs the heavy motor (`low`, usually on the left) and light motor (`high`) at strengths from `0.0` to `1.0`, replacing any active rumble. `update_gamepads` on the input of `pad` stops the motors when `seconds` elapses; `rumble(pad, 0.0, 0.0, 0.0)` stops them immediately. Does nothing if the controller has no motors.

#### What each system sees

- **Linux**: lists any evdev device reporting `BTN_SOUTH` and a left stick (the minimum in the [Linux gamepad layout](https://docs.kernel.org/input/gamepad.html)), found at the next update after it is plugged in. Old joysticks (`BTN_JOYSTICK`) are not listed. Unreadable devices are skipped, and read-only devices work without rumble (desktop sessions usually grant read access to the active user). Sony and Nintendo drivers report north and west by position while others (such as `xpad`) report by Xbox letter; `gamepad` uses the vendor ID so both map by position. Generic HID controllers (`hid-generic`, with no dedicated kernel driver) number buttons in firmware order rather than the kernel layout, so some buttons, the right stick, or triggers may map to different names (`gamepad` has no model database). Let players rebind controls.
- **Windows**: up to 4 XInput controllers (Xbox and compatible). PlayStation and Nintendo controllers appear only through a translation layer such as Steam. Newly plugged-in controllers take up to 1 second to appear because polling empty XInput slots is slow.
- **macOS** (11 or later): any controller supporting GameController's extended profile. `update_gamepads` pumps the main run loop once to receive controller updates. Input is read even when the app is in the background, matching Linux and Windows.
- **Android**: any controller the phone pairs with over Bluetooth or USB, only inside an app (see [apk](#apk)). Android names the buttons and axes of the controllers it knows, and leaves the others as Linux reports them, which `gamepad` also reads. The small remotes of VR headsets must be in their game mode; in the others they send media keys or move a mouse. While the app is behind another one it hears nothing, and all buttons read as up. Up to Android 11, `rumble` turns both motors with the higher of the two strengths. In a program that never calls `open_gamepad_input`, the system uses the controller itself: `PadEast` is the Back button, and the left stick arrives as arrow keys.

On Linux, `gamepad` uses only the C library. On Windows, it loads `xinput1_4.dll` (or `xinput9_1_0.dll`) during the first `open_gamepad_input`. On macOS, it loads the GameController framework during the first `open_gamepad_input` and CoreHaptics on the first rumble, so programs start without them; it links `libobjc`, `Foundation`, and `CoreFoundation`.

---

## apk

Packs a program into an app (`.apk`) that Android phones install. It needs no Android SDK and runs on every system; only `openssl` must be installed, to sign the app.

```flag
use apk

func main():
    app := App{id = "com.example.ball", name = "Ball", permissions = ptr(["android.permission.INTERNET"]), files = ptr([{"ball.png", "art/ball.png"}])}
    failed := write_apk("ball.apk", app, ptr(["libball.so"]), "ball.pem")
    if failed != null:
        eprint(failed)
```

- `write_apk(path: &strview, app: App, libraries: &listview[&strview], key: &strview) -> (FsError|ApkError)?`: writes the app to `path`. `libraries` holds the program compiled with `flagc -target android-arm64 -shared` (every phone of today), with `-target android-x86_64 -shared` (emulators), or both. See [Android](Reference.md#android) for the whole process.

`key` is a file with the private key that signs the app, created the first time. **Keep that file and do not publish it**: Android accepts a new version of an app only when the same key signed it, and anyone who has it can sign one.

```flag
type App:
    id: &strview
    name: &strview
    version: &strview = "1.0"
    build: i32 = 1
    icon: &bytesview = []
    permissions: &listview[&strview] = []
    files: &listview[(&strview, &strview)] = []
    landscape: bool

type error ApkError:
    reason: &strview
```

- `id` names the app for Android, like `com.example.ball`: two or more words with a dot between them, each a letter followed by letters, digits, or `_`. Two apps with the same `id` are versions of one app.
- `name` appears below the icon, and `version` in the settings of the phone.
- `build` numbers each version. Android refuses to go back to a lower one.
- `icon` holds the bytes of a square PNG. When empty, Android shows its own.
- `permissions` lists what the app asks Android for, by its full name, like `android.permission.INTERNET`.
- `files` lists the files to pack: the path the program opens, and where the file is now. Android unpacks nothing by itself, so when a new version first starts, `window` writes them to the folder of the app, which is the current directory of the program: `read_file("ball.png")` works as on a computer.
- `landscape = true` keeps the app horizontal, however the phone is held.

---

## System and GPU bindings

These modules declare the APIs exposed by C and Objective-C headers, letting programs call system and GPU libraries directly or build a layer on top. Scripts in `tools/bindings` generate them from official headers while keeping C names intact, so each API's documentation applies as written.

| Module | Declares | From |
|---|---|---|
| `vulkan` | Vulkan 1.4 and extensions: every loader-exported function, plus a `PFN_` type for all others | Khronos Vulkan-Headers |
| `d3d11` | Direct3D 11.0-11.4, DXGI 1.0-1.6, and `d3dcompiler` | mingw-w64 headers |
| `metal` | Metal and `CAMetalLayer` | Apple's metal-cpp |
| `objc` | Objective-C runtime and Foundation | macOS headers and metal-cpp |
| `x11` | Xlib, Xutil, XKB, Xrm, Xcursor, XRandR, and XInput2, including all keysyms and cursors | X11 headers |
| `win32` | Windows, messages, input, clipboard, and DPI (`user32`), drawing contexts (`gdi32`), DLLs and errors (`kernel32`), `shcore`, `dwmapi`, `imm32`, and `shell32` | mingw-w64 headers |
| `cocoa` | Window, event, screen, cursor, pasteboard, menu, image, and panel classes of AppKit | objc2-app-kit crate, generated from the macOS SDK |
| `android` | `ANativeActivity`, its window, input, looper, sensors, configuration, assets, and log, plus JNI | Android NDK headers |

#### What C becomes

- **Functions**: keep their names in a target-guarded `extern` block, so programs targeting another OS still compile unless they call them. A library links only when the program uses one of its functions or variables (see [extern](Reference.md#extern)), so `use vulkan` does not require Vulkan to be installed until you call into it.
- **Structs**: keep their field names and C layout. For `x11`, `vulkan`, `win32`, `d3d11`, and `android`, `tests/*_sizes.flg` verifies that every struct and union matches its C size.
- **Unions**: become untagged unions (`type VkClearValue = VkClearColorValue||VkClearDepthStencilValue`); read a member by converting to it (`VkClearDepthStencilValue(value)`).
- **Bit fields**: merge into one field of their type, named after the fields it holds (`instanceCustomIndex_mask: u32`).
- **Handles**: pointers to a void type (`type VkInstance = *VkInstance_T`, `type HWND = *HWND__`). Pass `0 as VkInstance` for C's `NULL`.
- **`enum`s and `#define`s**: become untyped constants that adopt their target type (`DXGI_FORMAT_B8G8R8A8_UNORM`, `WS_OVERLAPPEDWINDOW`, `XK_Escape`). A C `enum` type becomes an alias of its integer type.
- **Text and sizes**: `const char *` is `cstr`, Windows `WCHAR` strings are `wstr`, and `size_t` is `i64`.
- **Reserved names**: names reserved by Flag get a trailing `_` (`hash_`, `in_`).

#### Direct3D 11 objects

Each COM interface is a struct whose `lpVtbl` points to its method table, and each method also has a function taking the object first, so `CreateBuffer(device, desc, data, ptr(buffer))` calls `device.lpVtbl.CreateBuffer(device, ...)`. Parent interface methods work on child interfaces too, so `Release(texture)` works on every object. Interface `IID_` constants (`IID_ID3D11Texture2D`) are `GUID` values passed as written. `d3d11` uses `win32` for Windows types.

#### Objective-C objects

Each class is a void type used behind a pointer (`*NSWindow`, `*MTLDevice`). Methods are functions named after their selector, with `:` replaced by `_` and the trailing `:` dropped (`initWithContentRect:styleMask:backing:defer:` becomes `initWithContentRect_styleMask_backing_defer`). Instance methods take the object first; class methods take the class itself:

```flag
use objc
use metal

device := MTLCreateSystemDefaultDevice()
buffer := newBufferWithLength_options(device, 1024, MTLResourceStorageModeShared)
descriptor := init(alloc(MTLRenderPipelineDescriptor)) # a class method takes the class as a value
release(buffer)
```

Each class also inherits the methods of its parent classes and `NSObject` (`retain`, `release`, `autorelease`, `description`, `alloc`, `init`, `new`), accepting that class directly. These methods exist only on macOS. Since they find their classes by name at run time, `objc`, `metal`, and `cocoa` always link their frameworks (Foundation, Metal and QuartzCore, and AppKit). They dispatch via `objc_msgSend`, which `objc` declares along with the rest of the runtime, so you can also send any selector manually: `(objc_msgSend as extern func(id, SEL) -> id)(object, sel_registerName("name"))`. Objects returned by methods whose names do not contain `new`, `alloc`, `copy`, or `init` are autoreleased; wrap code that creates many of them in an `NSAutoreleasePool` (`pool := init(alloc(NSAutoreleasePool))`, then `drain(pool)`).

`objc` also declares `CGPoint`, `CGSize`, `CGRect`, and their AppKit names `NSPoint`, `NSSize`, and `NSRect`.

#### Regenerating the bindings

`tools/bindings/cgen.py` generates `x11`, `vulkan`, `win32`, `d3d11`, and `android` from C headers via libclang, along with their size tests. `tools/bindings/applegen.py` generates `objc`, `metal`, and `cocoa`. Both scripts list their prerequisites at the top.
