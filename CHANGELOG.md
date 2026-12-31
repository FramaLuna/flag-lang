# Changelog

## 0.10.0

Faster integer loops and native code, plus an optional `-cache` for checks, native builds, and tests.

### New Features

- **Incremental checks.** Run `flagc src -check -cache .flag-cache` after edits. Flag still parses all sources, can check an edited integer function alone when its calls stay the same, and rechecks direct callers after a signature change. Some literal edits in larger functions, like changing `4` to `5` in `size < 4 * width`, need only a range check.
- **Native build cache.** With `-cache dir`, native builds can reuse per-function assembly after inlining and lowering, while still emitting global data and linking. Use a private directory and `FLAG_CACHE_STATS=1` for reuse counts.
- **Incremental tests.** `flagc test src -cache .flag-cache` reuses a previous pass only when the test and all helpers it calls, directly or indirectly, are unchanged and Flag can establish that the result depends only on those inputs. Failing tests and tests with external effects run fresh, and omitting `-cache` runs everything fresh. `./test.sh build/flagc -cache build/test-cache` can reuse matching error diagnostics.
- **Offline docs.** `flagc -docs` includes [Backend optimizations](docs/Backend.md), covering these optimizations and the limits of `-cache` (`-debug`, `-memory`, `-at`, `@embed`, and WebAssembly).
- **Documentation site.** [Flag](https://framaluna.github.io/flag-lang/) publishes searchable manuals, direct chapter links, per-chapter Markdown, and runnable examples checked with the release compiler.

### Performance

- **Loops.** On x86-64 and ARM64, eligible integer reductions like `s += x and mask` can use SIMD, while float sums keep their order. Eligible counted loops can also drop proven bounds checks.
- **Native code.** Eligible 32-bit constant divisions and remainders can lower to multiplication and shifts. The backend also improves short copies, register preferences, x86-64 addressing, and ARM64 immediates and addressing.

### Fixes

- **Overlapping copies.** Overlapping assignments preserve the source, including large native copies using `memmove`.
- **Scaled global addresses.** On x86-64, folding a scaled address preserves a global's address when its symbol cannot fit in the displacement.
- **Cached library and docs.** A standalone `flagc` restores missing or empty cached `core.flg` and doc files.
- **Duplicate active tests.** `flagc test` rejects two active tests with the same qualified name instead of running the first twice.

## 0.9.0

Apps for Android, video, and drawing on Linux that asks for less of the GPU.

### New Features

- **Android targets:** `-target android-arm64` and `-target android-x86_64` build programs and libraries for Android 10 or newer. `flagc` links them with the Android NDK whose folder `ANDROID_NDK_HOME` names. `@android()` tells Android apart, and `@linux()` is `true` there too. See [Android](docs/Reference.md#android).
- **Apps:** the module `apk` packs a program into an app that a phone installs, with its icon, permissions, and files, without the Android SDK. `window`, `gpudraw`, `audio`, and `gamepad` work in it. See [apk](docs/Library.md#apk).
- **Touch screens:** `window` gives `TouchDown`, `TouchMoved`, and `TouchUp` for each finger. `safe_area` tells which part of the screen the system leaves free, and `show_keyboard` shows the keyboard of the phone. See [window](docs/Library.md#window).
- **Video:** the module `video` decodes H.264 and H.265 with the decoder of the system on Android, Windows, macOS, and Linux. `update_texture` of `gpudraw` puts its pictures in a texture and converts their colors on the GPU. See [video](docs/Library.md#video).
- **`android` bindings:** the native activity, its input, sensors, and log, plus JNI, generated from the NDK headers. See [System and GPU bindings](docs/Library.md#system-and-gpu-bindings).

### Changed

- **`Event` of `window` has three more variants:** a `switch` over an `Event` that lists every variant no longer compiles until it handles the touches, or ends in `case:`.
- **Textures without waits on Linux:** `update_texture`, `load_texture`, and new letters of a font no longer wait until the GPU has drawn the frame before.
- **Vulkan 1.1 on Linux:** `gpudraw` asked for Vulkan 1.3. It now draws the same with 1.1, so it opens on older GPUs.

### Fixes

- **Minimized windows:** while the window showed nothing, `frame` of `gpudraw` returned at once every time, and a program that draws without pause used a whole core. It now returns 20 times per second.

## 0.8.1

Literals that take their type in a call, fixes for names shared with libraries, exact waits on Windows, and windows that open hidden and choose when to close.

### New Features

- **Literals take their type in a call:** `append(points, {1, 2})`, `f([30, 40])` for an `array[i32, 2]`, `f(ptr([1, 2]))` for a `&listview[i32]`, and `points[0] == {1, 2}` compile without naming the type. So do `l: &list[u8] = heap([1, 2])` and, with a generic type of yours, `s: Set[Flag] = set([Hidden, Local])`, whose elements took their own type before. What already compiled means the same. See [Literals](docs/Reference.md#literals).
- **Windows that open hidden:** `open_window(..., shown = false)` and `show(w)` of `window` let a program set the position and size of its window, or maximize it, before the user sees it. See [window](docs/Library.md#window).
- **Programs that refuse to close:** `keep_open(s)` of `gpudraw` goes on after `frame` returned `false`, to ask about unsaved work first. See [gpudraw](docs/Library.md#gpudraw).

### Changed

- **Changing the length of a copy is an error:** `append(items, 7)` with `items: &list[i64]` as a parameter compiled, and the caller never saw the element, or was left with freed memory when the list moved. It now fails with `cannot change items; it is a copy of what the caller passed, take it as *&list[i64]`. The same holds for `&str` and `&map`, for `pop`, `remove`, `clear` and `+=`, and for an owner in a struct taken by value. See [Ownership, views, and copying](docs/Reference.md#ownership-views-and-copying).
- **No fade on Windows:** a new window appears at once. The system faded it in over a quarter of a second, which hid what the program drew meanwhile.
- **The system asks to close:** shutting Windows down, and Quit from the menu or the Dock of macOS, now give each window a `Closed` event, as its close button does. Before, the system ended the program without telling it.

### Fixes

- **Names of your program inside libraries:** a global of your program no longer replaces a name that a library or a package uses. A program with its own `HTCAPTION` did not compile with `window`, and one with its own `func sqrt(x: f32) -> f32` changed what `font` computed. The same holds for modules: a module can also give a local variable the name of a global of the program. See [Modules](docs/Reference.md#modules).
- **Waits on Windows:** `sleep`, `ready`, `wait_for` of `window`, and `limit` of `gpudraw` no longer wait up to 15 ms too long. A `sleep` of 16.6 ms took 31.7 ms and now takes 17.3.
- **`set_size` on macOS:** the window grows down from its top left corner, as on the other systems. It grew up from the bottom.
- **Code after an `if` that never runs:** when the compiler knew that an `if` was false, the code after it could read a list before it was filled, and the program stopped with a false `index 0 out of bounds for length 0`.
- **Text in a union:** an inlined function that returns `&strview|i32` no longer gives a wrong address for its text.
- **Operators on elements of a view:** `==` and your own operators take `view[i]`, and comparing two `&list[array[i64, 2]]` compiles.
- **Overloads with a union:** `f(x: $T)` wins over `f(x: $T?)` for a plain value, and `f(x: &listview[$T])` over `f(x: $T?)` for a view, as the documentation says. The first chose the other one, and the second was ambiguous.
- **`defer` on a checked variable:** after `if v is Bad: return`, `defer v = v + 1` no longer fails with `error-bearing variable v is never checked`.
- **C structs on riscv64:** the field after a nested struct is passed and returned from its own place.
- **Compiler crashes:** `flagc` no longer stops with `index 0 out of bounds for length 0` in some functions that pass a temporary array to a call and return a struct or several values, nor when an address becomes a float, divides or shifts. An index past 2 GiB compiles on x86-64 and gives the usual index error.
- **Compile time:** very big functions compile two to five times faster.
- **Memory checker:** fewer false warnings and more real ones. See [The memory checker](docs/Reference.md#the-memory-checker).
  - What `pop` and `remove` give back is apart from what stays: freeing the rest of the list no longer warns about it, and losing it does.
  - A walk can free an owner of its element and give it a new one, also under an `if`, and losing the old one warns.
  - Emptying a list with `remove`, using it as a queue, and splitting it into another list in a walk no longer warn.
  - It finds an element added twice, a queue that is never emptied, and rows freed without what they hold.
- **Errors in a map literal** point to the key or the value with the wrong type, not to the library.

## 0.8.0

A major release with broad improvements to the language and its library: types that say who can change a list, a type for bytes, indexing and `for` that any type can define at full speed, and libraries for graphics, sound, images, fonts, and game controllers.

> **Migrating from 0.7:** Most programs need a few renames. The compiler names the new function when you use an old one (`'exists' has been renamed to 'path_exists' in module fs`). Read [Renames and moves](#renames-and-moves) and [Silent breaking changes](#silent-breaking-changes) below.

### New Features

#### Language

- **`&listslice[T]`:** Elements of a list or array that a function can change but not grow, between the owner `&list[T]` and the read-only `&listview[T]`. An owner converts to a slice or a view, and a slice to a view, never the other way. `sort`, `flip`, and `swap` take a slice. See [Fat pointers](docs/Reference.md#fat-pointers).
- **`byte`:** A byte of a file, a socket, or a text, distinct from the number `u8`. `*byte` is a raw address. `core` names `&bytes`, `&bytesslice`, and `&bytesview`, and text converts to a `&bytesview` by itself. See [byte and u8](docs/Reference.md#byte-and-u8).
- **In-place `for`, `reverse` indexes, and `core` operators:** An `operator next` that declares a pointer result (`-> *T|IterationEnd`) yields the element in place, so assigning to the loop variable changes it. An `operator []` gives an assignable element only when it declares a pointer result (`-> *T`), and an `operator reverse` whose state has an `index: i64` field supports `for i, x in reverse x`. The `[]` and `for` of lists, slices, views, and text are now operators of `core` written the same way, and cost the same. See [Protocol operators](docs/Reference.md#protocol-operators).
- **Conversions that can fail:** An `operator =` can return a value or an error (or `null`), and `try`, `trust`, `iferror`, and `ifnull` convert and handle it at once: `try price: f64 = d["price"]`, `port: i64 = d["port"] iferror 8080`, `name: &strview = d["name"] ifnull "anonymous"`. `try x = v` works on existing variables too. See [Errors](docs/Reference.md#try-trust-iferror-and-ifnull).
- **Arithmetic in types:** The count of a type can be any integer expression that the compiler knows, such as `words: array[u64, ($$size + 63) / 64]`.
- **Names for fat pointers:** `type fatptr bytes = &list[byte]` is used as `&bytes`.

#### Library

- **`gpudraw`:** 2D drawing on the GPU for games and app interfaces on a window opened with `window`, using Vulkan on Linux, Direct3D 11 on Windows, and Metal on macOS. Draws rectangles, rounded rectangles, borders, shadows, circles, lines, triangles, polygons, gradients (rounded too), arcs, textures (with mipmaps on smooth textures so they do not shimmer when drawn smaller), and TrueType and OpenType text (with DejaVu Sans bundled), and rotates rectangles and textures around any point. Includes render targets, screen capture (`read_screen`), clips, a 2D camera, geometry helpers (`overlap`, `contains`, `distance`), color helpers (`color_from_hsv`, `fade`), and keyboard and mouse state (including `mouse_delta`). `frame(s, wait = true)` sleeps until an event arrives for programs that redraw only on input, and shows nothing new when the program drew nothing, and `limit` caps frames per second. See [gpudraw](docs/Library.md#gpudraw).
- **`image`:** Decodes PNG, JPG, BMP, GIF, and QOI images into 8-bit RGBA, and encodes RGBA PNG files. See [image](docs/Library.md#image).
- **`font`:** Reads TrueType and OpenType (CFF outlines) fonts and renders antialiased glyph bitmaps. See [font](docs/Library.md#font).
- **`sound`:** Decodes WAV, Ogg Vorbis, and MP3 audio, whole or piece by piece, and encodes WAV. Has no OS dependencies and also builds for WebAssembly. See [sound](docs/Library.md#sound).
- **`audio`:** Plays sounds, music, and program-generated samples on the default output device or one of `audio_devices()`, on Linux (PulseAudio, PipeWire, or ALSA), Windows (WASAPI), and macOS (AudioQueue). See [audio](docs/Library.md#audio).
- **`window`:** Cross-platform window and event API for Linux (X11), Windows, and macOS. Supports physical key positions, input-method text input, mouse, scrolling, resizing, fixed-size windows, minimum size (`set_min_size`), focus, `hovered`, cursor shapes, clipboard, fullscreen, display scale, windows with no title bar and of any color, dragging, minimize, maximize, restore, `minimized`, position, waiting with a time limit, a program that keeps running while the user moves or resizes its window (except on macOS), and waking from another thread. `native(w)` returns the platform handles needed to create a GPU surface. On Linux it loads `libX11.so.6` when a window opens, so programs need no `libX11` to start or cross-compile. See [window](docs/Library.md#window).
- **`gamepad`:** Reads game controllers (buttons, sticks, and triggers) and controls rumble on Linux (evdev), Windows (XInput), and macOS (GameController), without requiring a window. See [gamepad](docs/Library.md#gamepad).
- **System and GPU bindings:** Added `vulkan`, `d3d11` (with DXGI), `metal`, `objc`, `x11`, `win32`, and `cocoa`, declaring everything their headers offer under C names for direct GPU and window-system calls. Generated from official headers by `tools/bindings`, with tests checking that every struct of `x11`, `vulkan`, `win32`, and `d3d11` matches its C size. See [System and GPU bindings](docs/Library.md#system-and-gpu-bindings).

### Changed

- **`&listview[T]` only reads:** Changing an element, taking its address, or assigning to the variable of a `for` over a view is an error. Take a `&listslice[T]` to change elements. Slicing a list or an array gives a slice, and `split`, `words`, and `tmp(items)` now return a `&listslice`.
- **`*bytes` is `*byte`, and text bytes are `byte`:** `bytes` is now the list of bytes `&bytes`. Indexing text (`s[i]`) and dereferencing `cstr` (`c.*`) now give `byte` instead of `u8`. `byte` does not implicitly convert to integers or index a list or array (convert with `u8(...)` or `i64(...)`). `add_byte`, `view(data)`, `snprintf`, and `*array[byte, N]` to `&strview` now use `byte` instead of `u8`.
- **`fs`, `os`, and `net` work with bytes:** `read_file` returns `&bytes`, `read_bytes` returns a temporary `&bytesview`, `os.random_bytes` takes a `&bytesslice` (instead of `&listview[u8]`), and `write_file`, `append_to_file`, and `send` take a `&bytesview` (text works as it is). `view(data)` shows bytes as text. `@embed` now gives a `&bytesview` instead of `&strview`, so it no longer converts implicitly to `&strview` or `cstr` (use `view(DATA)` for text, or `ptr(DATA.*) as cstr`).
- **`net` types and unbuffered TCP/UDP:** Renamed `Server`, `Socket`, and `Udp` to `TcpServer`, `TcpConn`, and `UdpSocket`. A `TcpConn` moves bytes directly with unbuffered `send` and `receive` instead of `File`-style `read`, `write`, `read_line`, and `flush`. `open_tcp_server(host, port)` requires `host` first, `poll_conn` accepts without waiting, and `receive` on a `UdpSocket` returns `(Address, &bytesview)|NetError`. See [net](docs/Library.md#net).
- **Fat pointers of your own do not convert by their fields:** A `type fatptr` that starts with the fields of another one no longer converts to it by itself; declare an `operator =`. A `&ring` no longer passes for a `&listview`, which showed its elements out of order.
- **`IterationEnd` is not an element:** `&list[i32|IterationEnd]` is an error; use `null` or an empty type of yours.
- **`json` reads like a map:** `d["user"]["name"]`, `v[0]`, `for item in v`, and `entries(v)` replace `get`, `item`, and `children`, and assigning a value to a type converts it. See [json](docs/Library.md#json).
- **`bitset` counts in bits:** `BitSet[100]` holds 100 bits, where `Bits[2]` held two words.
- **`run_with_output` returns the output** with the exit code instead of filling a `&str`.
- **Functions named like a built-in type** are an error: `i32 is a built-in type and cannot be redeclared`.
- **`inline` with `-debug` and `-memory`:** Functions marked `inline` are inlined with `-debug` too, and before `-memory` checks the program.
- **`raylib` is gone:** Replaced by `gpudraw` for 2D drawing and `audio` for audio on every platform, with no prebuilt library to bundle or install. `gpudraw` has its own API rather than raylib's; migrate programs to opening a window with `open_window`, calling `open_gpu_screen` on it, and using `frame` and the drawing functions in `gpudraw`. 3D drawing, models, and custom shaders have no replacement yet. Programs that need to keep raylib can copy `raylib.flg` from Flag 0.7.0 into a `raylib` folder next to the program, replace `*bytes` with `*byte` in it, write `use "raylib"`, and link a `libraylib.a` with `-cc -L.` (checked on Linux).
- **Clearer messages:** Many errors of `json`, `net`, `os`, channels, `flagc test`, and `-memory` have new texts, such as `invalid JSON at line 3, column 14: expected ':' after the key`.
- **Libraries link when used:** An `extern` block now links its library only when the program uses one of its functions or variables. Empty blocks still always link. See [extern](docs/Reference.md#extern).

### Renames and moves

| 0.7 | 0.8 | Notes |
|---|---|---|
| `*bytes` | `*byte` | |
| `flush()`, `flush(f)` | `flush_all_files()`, `flush_file(f)` | |
| `read(f, into, size)` | `read_bytes(f, size)` | Returns a temporary `&bytesview`, or `null` at the end |
| `items(text)` | `data: &bytesview = text` | |
| `fs.exists` | `path_exists` | |
| `fs.append_file` | `append_to_file` | |
| `fs.base_name`, `fs.dir_of`, `fs.extension` | `file_name`, `file_dir`, `path_extension` | Now ignore a trailing `/` |
| `fs.modified_time` | `last_modification_time` | |
| `os.executable` | `program_path` | |
| `os.output(command, out)` | `run_with_output(command)` | Returns `(i32, &str)\|FsError` |
| `os.start` | `spawn` | |
| `os.symbol`, `os.close(library)` | `find_symbol`, `unload_library` | |
| `net.listen(port, host)` | `open_tcp_server(host, port)` | The host goes first and is required |
| `net.accept` | `wait_conn` | |
| `net.connect`, `net.udp`, `net.address` | `connect_tcp`, `open_udp`, `find_address` | |
| `net.port`, `net.timeout` | `local_port`, `set_timeout` | |
| `net.Socket`, `net.Server`, `net.Udp` | `TcpConn`, `TcpServer`, `UdpSocket` | |
| `read`, `write`, `read_line`, `flush` on `Socket` | `receive`, `send` | Unbuffered; `flush` is removed |
| `receive(u, into)` on `Udp` | `receive(u)` | Returns `(Address, &bytesview)\|NetError` |
| `json.Document`, `json.Node` | `Json`, `JNode` | `JNode.text` replaces `from`/`to`; `Document.text` is removed |
| `get(d, at, "a.b")`, `item(d, at, i)`, `kind(d, at)` | `d["a"]["b"]`, `v[i]`, `kind(v)` | |
| `number(d, at)`, `integer`, `boolean`, `text` | `x: f64 = v iferror 0.0` | Also `f64\|NotFloat`, `i64\|NotInt`, `bool\|NotBool`, `&strview\|null` |
| `children(d, at)`, `key`, `count`, `raw` | `for item in v`, `entries(v)`, `len(v)`, `print(v)` | |
| `use bits`, `Bits[words]` | `use bitset`, `BitSet[bits]` | |

### Silent breaking changes

These still compile, and do something else:

- **Printing or writing bytes shows numbers:** `print(read_file(path))`, `write(f, data)`, and `"text" + data` show `[104, 105]`. Write `view(data)`.
- **The order of a `&map` with text keys** is different, because its hash is.

### Performance

- **Sorting:** `sort` without a custom comparator compares with `<` in place instead of calling a function; sorting numbers takes about 40% less time.
- **Loops:** The test of a loop runs once per turn at its end, two counters that go together are one, and a branch whose answer is known is gone. Walking a list takes 5 instructions per element where it took 7. On x86-64, loops start at a multiple of 32 bytes, so the speed of a short one no longer depends on where it lands.
- **Conditions:** Each side of an `and` or an `or` in a condition jumps straight to where it leads, instead of making a `bool` that is tested again.
- **Structs:** Code that reads a copy reads the original when nothing changes it in between, and structs of up to 512 bytes stay in registers when the code uses few of their fields.
- **Maps with long text keys:** Hashing reads 8 bytes at a time.
- **`json`:** Looking up keys and walking a document are faster.
- **Faster overload declarations:** Compiling a program that uses libraries with many functions of the same name is faster, because each declaration compares a hash of its parameter types and `where` condition before comparing syntax trees.

### Bug Fixes

- **Conversions with an error or `null` in their result:** With an `operator =` that gives `i64|Late` (or `&strview|null`), writing `n: i64 = clock` compiled and stored garbage. It is now an error that says how to handle the `Late` or `null`.
- **`inline` in a mutual recursion:** A function marked `inline` that calls one that is not, which calls it back, is no longer rejected.
- **`-memory` and lists of owners that may be an error:** When a function returns `&list[Frame]|Bad` and each `Frame` holds a list, the path where it is `Bad` no longer warns of a memory leak.
- **`-memory` and wide elements:** Growing a list inside an element of 4 KB or more no longer overflows the stack of the checker.
- **`-memory` and returns inside a loop:** Returning a pointer to an element of the list that a `for` walks no longer warns `use after free:`. Giving an element a new block before a `return` or a `break` no longer warns of a memory leak.
- **`-memory` and copying a field beside an `Arena`, `Lock`, or `Channel`:** Passing or copying a struct's first field when a later field holds an `Arena`, `Lock`, or `Channel` no longer warns about copying that `Arena`, `Lock`, or `Channel`.

## 0.7.0

A major release that adds WebAssembly targets and moves the backend into Flag. `flagc -target wasm-wasm32` and `-target wasm-wasm64` emit WebAssembly modules directly with no C compiler, and the native backend is now QBE ported to Flag with no C sources left in the compiler. Existing programs keep compiling.

### New Features

- **WebAssembly:** `-target wasm-wasm32` builds a `.wasm` module using standard 32-bit memory (supported by every engine), and `-target wasm-wasm64` builds one using Memory64. Flag behaves the same on both: pointers and lengths are 8 bytes, and on `wasm32` only memory instructions use the low word of an address. `-shared` builds a module without `main`, and `-debug` includes function names. See [WebAssembly](docs/Reference.md#webassembly).
- **WASI:** Programs export `_start` and import from `wasi_snapshot_preview1` only the functions their code reaches: `fd_write`, `fd_read`, `args_sizes_get` and `args_get` (for `@argc()` and `@argv()`), and `proc_exit`. A `wasm32` program runs unchanged on wasmtime or Node's `node:wasi`; on `wasm64`, the host provides the same functions with 64-bit pointers and sizes. When a program uses function values, it exports `__indirect_function_table` so the host can call them back.
- **Optimized WebAssembly:** Each function runs through the same optimization passes as native targets and keeps values in WebAssembly locals and on the stack. `simd` values lower to SIMD128 `v128`, dense `switch` statements use `br_table`, and value-selecting `if` branches lower to `select`.
- **`@wasm()`, `@wasm32()`, and `@wasm64()`:** Platform builtins for the WebAssembly targets, usable in expressions and in `where`.
- **The library on WebAssembly:** `math` needs no host imports, and floats format and parse with the same digits as on Linux. The shadow stack is 8 MiB (matching a native main thread) and prints `flag: stack overflow` when exhausted. `fs`, `os`, and `net` do not build on WebAssembly.

### Changed

- **The backend is written in Flag:** QBE's passes (SSA construction, optimizations, calling conventions, instruction selection, register allocation, and assembly emission) are ported to Flag for `x86_64`, `arm64`, and `riscv64`. The frontend emits backend instructions directly in memory with no text IR or translation layer in between. The port was verified to emit byte-identical assembly to QBE across the compiler, tests, and examples on all six native targets. The backend checks its own invariants (as QBE's assertions did), stopping with the broken rule rather than emitting wrong code, and names its passes, data, and instructions in Flag's terms. See [The backend](docs/Reference.md#the-backend) for its files and pass order.
- **QBE's C sources are gone:** `vendor/qbe` has been removed from the repository, along with `./build.sh sanitize` (which checked QBE's C code). The bootstrap seeds in `boot/` are now `gzip`-compressed assembly of `flagc` for each of the six native targets (9.1 MB total, down from 18.5 MB for the three `.ssa` seeds in 0.6.3), so every native host bootstraps from its own seed and `build.sh` needs `gzip`.
- **`-memory` follows bigger functions:** The memory checker now tracks up to 1024 memory blocks per function, and numeric fields no longer consume a block, so larger functions stay checked. `flagc`'s WebAssembly writer passes `-memory` with no `@trust`, and the backend passes it with no file-level `@trust` (only a single `@trust` line).
- **More platforms in the releases:** Linux `arm64` and macOS `x86_64` are now first-class targets, built and tested natively in CI with release archives included. CI also bootstraps the compiler on `riscv64` under qemu, and runs the tests there: a cross `gcc` builds them natively and qemu runs only each test program.
- **WebAssembly tests on both widths:** Each line of a test's `.args` file runs a separate build, so WebAssembly tests build for both `wasm32` and `wasm64`. `./test.sh` runs them under `node` through `tests/wasm.js` (a small WASI host) and reports how many were skipped when no compatible `node` is available.
- **Tests in parallel:** `./test.sh` runs one test per core and prints the same report as before, in the same order; `JOBS=1` runs them one at a time.

### Performance

- **Jump tables:** An integer `switch` with dense literal values now dispatches through a jump table (one load and one jump regardless of case count). With 256 cases, this takes 47% fewer cycles on random inputs and 45% fewer on sequential inputs; a 20,000-case `switch` compiles in a third of the time with half the memory. Literals are counted by value rather than by case, so a few cases with many values qualify too, ranges of up to 128 numbers (such as `'a'..='z'`) join the table, and isolated outliers no longer keep the remaining values out. Tables store relative offsets within the code so they need no relocations (including in `-shared` libraries), and lower to `br_table` on WebAssembly.
- **Spilling by distance:** When more values are live than registers, the backend now spills the values needed farthest in the future instead of those used least frequently. A physics kernel runs in 12% fewer cycles, and 43% fewer with every helper marked `inline` (which now speeds it up instead of slowing it down).

### Bug Fixes

- **Variables that trade values in a loop:** When more values were live than registers, an `i32` or `f32` on the stack could be copied as 8 bytes and overwrite its neighbor (producing wrong results on `x86_64`), and swapping two spilled integers produced assembly the assembler rejected.
- **Comparisons in a library on `x86_64`:** In a `-shared` library, reading a `context` field between a comparison and the `if` testing it no longer causes the `if` to take the wrong branch.
- **`x86_64` flags after unsigned float conversions:** An `if` right after converting between a float and a `u64` no longer takes the wrong branch.
- **Masks of a variable set in a loop:** A mask like `(a and b) and a and 7`, or a `u8(...)` of the same, is no longer dropped when the variable changes in a loop, which kept its high bits (with or without `-debug`, on every target).
- **Unused struct results:** Calling a function that returns a large struct without reading the result no longer writes through an uninitialized register.
- **Constant arrays indexed from a number other than 0 on macOS `arm64`:** Reading `codes[n - 10]` from a constant byte array no longer causes the linker to fail with `relocation ... is not supported`.
- **Contexts on `riscv64`:** Fields of a `context` after the first were accessed at the wrong offset because GNU `as` counted the context's address twice, which could read another context's values or abort with `flag: this &list has no memory to grow in: give it heap([]) or arena(a, [])`.
- **C structs in the last float register on `riscv64`:** A struct argument holding a float now takes the last free float register (or, for a float and an integer, the last free general-purpose register) as the C calling convention says. It used to move to general-purpose registers, so C read the wrong values, or a Flag `export func` called from C did.
- **Small C structs on the stack on Windows:** A struct of 1, 2 or 4 bytes passed to C after the fourth argument now takes a whole 8-byte stack slot, as the Windows x64 convention says. It took only its size, so C read the arguments after it wrong.
- **`riscv64` crash in the backend:** A nested conditional choosing between `1` and `0` (such as `x if all else 1 if n > 4 else 0`) no longer stops the compiler with an assertion.
- **Debug information of the last function:** `-debug` omitted the last function of the program from DWARF (such as an `export func` that `main` never calls), leaving debuggers unable to see its parameters or call it.
- **Programs of 16 files or more:** `flagc` no longer hangs when loading the 16th file of a program.
- **Assembler warnings on `x86_64`:** Converting a float to `i64` in a function with spilled stack values no longer triggers the assembler warning `0x8000000000000000 shortened to 0x0000000000000000`.
- **`main` with `where`:** A `main` whose `where` condition is false on the current target is no longer treated as the entry point, so `func main() where false:` fails with `error: missing entry point: expected a top-level 'func main()' with no parameters`. Programs can define one `main` per system (such as `where @linux()` and `where @windows()`), and two active `main` functions are an error.
- **Atomic results:** A function declared `-> atomic[T]` now reports an error at the declaration even when no `return` reaches it, and function types that take or return an atomic by value are rejected too.
- **`-overlay` in folders:** New `.flg` files that exist only in the `-overlay`, not saved yet, inside a folder given on the command line are now included in the program at any depth, matching the behavior in a quoted `use` folder.
- **Stepping in a debugger:** `next` no longer skips the target line of a jump when values move along the edge (such as the line after a `switch`), and no longer stops twice on the first line of a loop. Stopping on a `switch` with a non-literal case now shows the `switch` line rather than that case's line.
- **Crash reports with threads:** when one thread crashes while another is writing a line, the report waits a moment for that line instead of letting it land in the middle of the report.
- **Function values in `-memory`:** Calling a function value whose type matches the program's first function no longer reports a false memory leak in contexts.
- **`-memory` and `simd` lanes:** A load or store of a whole `simd` now counts its 16 bytes, so a data race between it and a write to one of its lanes in another thread is reported.
- **Growing elements through a runtime index:** Calling `append(groups[i % 2], x)` in a loop no longer triggers a false `use after free:` warning in `-memory`.

## 0.6.3

A patch release that fixes a Windows crash with GNU `ld`, makes conditional expressions follow the expected type in more places, and adds `raylib` window controls. Existing programs keep compiling.

### New Features

- **Window controls in `raylib`:** `MaximizeWindow`, `MinimizeWindow`, `RestoreWindow`, `IsWindowMaximized`, `IsWindowMinimized`, `SetWindowPosition`, `GetWindowPosition`, and `SetWindowSize`.
- **Screen capture in `raylib`:** `LoadImageFromScreen`, `ExportImage`, and `SwapScreenBuffer`.

### Fixed

- **Windows crash with GNU `ld`:** Programs linked by a MinGW-w64 GCC such as the one in Strawberry Perl no longer crash on thread-local access. ASLR stays on.
- **Conditional arguments:** `f(1 if x else -1)` now passes an `i32` to `f(v: i32)`. The literals take the number type all overloads of the call agree on, and stay `i64` when the overloads differ.
- **Text conditionals into `&str`:** `s = "a" if c else "b"` now copies into the buffer of an existing `&str`, as `s = "a"` does.

## 0.6.2

A patch release that expands the `raylib` module so desktop UI applications can use it without their own `extern` declarations. The compiler is unchanged, and existing programs keep compiling.

### New Features

- **Fonts:** New `Font` and `GlyphInfo` types, with `GetFontDefault`, `LoadFont`, `LoadFontEx`, `LoadFontFromMemory`, `UnloadFont`, `DrawTextEx`, and `MeasureTextEx`.
- **Textures:** `GenTextureMipmaps`, `SetTextureFilter`, and the `TEXTURE_FILTER_*` constants.
- **Render targets and clipping:** A new `RenderTexture` type, with `LoadRenderTexture`, `UnloadRenderTexture`, `BeginTextureMode`, `EndTextureMode`, `BeginScissorMode`, and `EndScissorMode`.
- **Window and events:** `EnableEventWaiting`, `DisableEventWaiting`, `PollInputEvents`, `WaitTime`, `SetWindowMinSize`, `IsWindowResized`, `GetWindowScaleDPI`, and new `FLAG_WINDOW_*` flags, including `FLAG_WINDOW_HIGHDPI`.
- **Input:** `SetExitKey`, `IsKeyPressedRepeat`, `GetMouseWheelMoveV`, `IsCursorOnScreen`, `SetMouseCursor`, the `MOUSE_CURSOR_*` constants, and keys for navigation, `Delete`, and the right and left modifiers.
- **Clipboard:** `GetClipboardText` and `SetClipboardText`.
- **Shapes:** Gradients with `DrawRectangleGradientV`, `DrawRectangleGradientH`, and `DrawRectangleGradientEx`, rounded borders with `DrawRectangleRoundedLines` and `DrawRectangleRoundedLinesEx`, plus `DrawRectanglePro`, `DrawCircleSector`, and `DrawRing`.

## 0.6.1

A patch release with clearer compiler messages, rewritten documentation that now ships inside `flagc`, faster generated code, and a more precise `-memory` checker.

> **Upgrading from 0.6.0:** Correct programs keep compiling. Two syntax forms that only compiled by mistake are now errors, and a `-L` folder now takes priority over the library folder when both hold a file of the same name (see Changed). Any script that matches compiler message text will need to update to the new wording.

### New Features

- **`flagc -docs`:** Prints the folder containing the documentation for your installed compiler. It works offline and always matches your version, for example: `grep -n '^## ' "$(flagc -docs)/Reference.md"`.
- **Text and lists in gdb:** `lib/flag-gdb.py` (also included in the release package) shows `&str` as text and `&list` with its elements.
- **Constant pointers into a `shared context`:** `ptr` of a field or constant-index element of a `shared context` is now a compile-time value, usable in typed constants and field defaults.

### Changed

- **Compiler messages:** Every message from the compiler, `-memory`, and the runtime was rewritten. Each message says what failed first, followed by the rule or the fix. Warnings from `-memory` now start with the bug kind (`data race:`, `memory leak:`, `use after free:`, `dangling pointer:`).
- **Documentation:** The README, Overview, Reference, and Library were rewritten for clarity.
- **Stricter syntax:** Putting a space before `(` in a function declaration, operator declaration, or function type is now an error. Writing `&` before a type that is not a fat pointer (like `&i32`) is now an error too.
- **`-L` search order:** `-L` folders passed after `-cc` are now searched before the library folder, so your own `libraylib.a` links on Windows and macOS.
- **`print` on an `Arena`:** Shows `count` and `used` instead of the raw contents of its blocks.

### `-memory`

#### New warnings

- Reading a pointer inside a struct as an integer.
- A call that replaces a memory block in a context without freeing the old one.
- Reading a saved pointer to a loop element after that element was freed.
- Reading an element at a known index after freeing an element at an unknown index.
- A function that frees elements of a slice whose literal bound leaves out part of a list.

#### Fewer false warnings

- Handling a failed `realloc`.
- Computing the distance between two pointers into the same block.
- Reusing a temporary.
- Calling `pop` inside a `for` loop.
- Looping over a whole slice.
- Using a lock reached through a pointer to one element.
- Calling a local function value.
- A call that replaces a memory block in a context while a variable still holds the old one.

### Performance

- **Floats on x86_64:** Float copies and conversions no longer stall on the previous register value. A physics kernel takes 30% fewer cycles, and 48% fewer with `inline`.
- **Returned structs:** Structs of up to 48 bytes returned by a function now stay in registers, so returning a copy is no longer needed.
- **Long `switch`:** An integer `switch` with more than 32 cases now uses binary search for its literal values. With 256 random cases, it takes 28% fewer cycles.
- **Smaller stack frames:** Calls that return structs now share stack slots.

### Bug Fixes

- Deeply nested calls no longer overflow `flagc`'s stack. On Linux and macOS, `flagc` now uses a 16 MiB stack (matching Windows), so the 500 levels of nesting hold on arm64.
- `make_dir` no longer fails when another program creates the same folder at the same time.
- An `-overlay` with an empty `core.flg` now reports a compiler error instead of crashing. `-overlay` also now sees new unsaved files in the folder of a quoted `use`.
- A `return` in a function declared `-> atomic[T]` now has its own error. The error for passing a literal of enum variants to a generic now explains how to name the enum.
- **riscv64:** Taking the address of a C function now assembles with clang 14.
- **macOS:** Constants and text views now go in `__DATA,__const`. Running `-debug` without a linked program no longer fails in `dsymutil`.

## 0.6.0

This is a major release with broad improvements across the language, memory model, and tooling. Lengths and indexes are now `i64` (`usize` has been removed), shared thread state lives in `shared context`, `Lock[T]` wraps the data it protects, and `-memory` now delivers a concrete safety guarantee: outside `@trust`, any program that passes `-memory` without warnings will not leak memory, will not use memory after free, and will not have data races.

Owners now start unallocated and acquire memory explicitly via `heap` or `arena`, meaning literals never allocate. On the language side, 0.6 adds tuples and multiple return values, `a if c else b`, inclusive ranges (`..=`), `atomic[T]`, explicit type parameters (`type $T`), field default values, variadic `..items`, 32-byte `simd`, and directory imports with `use "path"`.

> **Migrating from 0.5:** Existing code will require updates. The compiler catches nearly all breaking changes and tells you how to fix them (for example, `temp` is now `tmp`). The few changes that compile without an error but behave differently are called out in Silent Breaking Changes below. See the Reference for the full specification of each rule.

### New Features

#### Language & Type System

- **Tuples & multiple return values:** Support for tuple types like `(i32, bool)`, multiple returns (`return a, b`), destructuring (`lo, hi := f()`), and parallel assignment (`a, b = b, a`).
- **Conditional expressions & inclusive ranges:** Added `a if c else b` and the inclusive range `a..=b` (ending at `b`).
- **Control flow with `ifnull` / `iferror`:** `return`, `break`, and `continue` can now appear at the end after `ifnull` and `iferror`, and assignments are allowed there in statement position.
- **Expanded type narrowing:** `x == null`, `x != null`, and `==` with a void type now narrow types just like `is`.
- **Explicit type parameters:** Added `type $T` to accept a type as an argument (e.g., `make(Point)`).
- **Default values:** Struct fields can now have default values, and parameter defaults can reference earlier parameters.
- **Variadic parameters:** `..items: T` collects trailing arguments as a view, supporting both `sum(1, 2, 3)` and spreading with `sum(..values)`.
- **Conditional compilation blocks:** Added `where c:` blocks, usable at file root for OS/architecture targets, and inside functions for any compile-time `where` condition.
- **Bitwise & low-level additions:** Added `noinline func`, `operator not`, bitwise negation via `not` on integers, pointer arithmetic (`+`, `-`) on `*bytes`, and `as` to reinterpret between any two same-sized types without a tag.
- **Directory packages:** `use "vendor/vec"` now loads a folder as a package.

#### Memory Safety & Concurrency

- **`-memory` safety guarantee:** `-memory` now enforces a documented guarantee (with its exact boundaries and remaining limits detailed in the Reference). It detects data races, tracks elements inside lists, arrays, and maps, catches dangling stack pointers after their block ends, flags unallocated owners, traces calls through function values, and names the specific variable holding a leak.
- **Memory model:** The Reference now formally specifies what one thread is guaranteed to see of another thread's writes.
- **Thread contexts:** Added `shared context` (a single value shared across all threads) and `inherited context` (copied into each thread spawned by `parallel`).
- **Hardware atomics:** Added `atomic[T]` with `get`, `set`, `add`, `swap`, and `compare_swap`, compiled directly to CPU instructions via five new QBE instructions.

#### SIMD, C Interop & Standard Library

- **32-byte SIMD:** Added 32-byte `simd` vectors and support for reading a `simd` vector directly from a slice of matching length.
- **`extern` enhancements:** `extern` blocks can now bind C global variables by address (`index: *i32 = "optind"`) and specify frameworks or files to link.
- **Library layout checks:** `load_library` now rejects dynamic libraries that define a program type with a different layout.
- **Standard library additions:** Added `file(fd, path)`, `hex(value, digits)`, `ring(i32)`, list assignment (`l = items`), `listen(port, host)`, `Socket.peer`, and working-directory support for `run`, `output`, and `start`.
- **Cross-compilation:** `./build.sh cross` builds flagc, tests, and examples for second-class targets and runs in CI.

### Changed

#### Types, Integers & Overloading

- **`i64` everywhere (`usize` removed):** Lengths, indexes, counts, and sizes are now `i64`. Addresses use `*bytes`, and C's `size_t` maps to `i64`.
- **Integer literals default to `i64`:** Untyped integer literals are now `i64` instead of `i32` (so `n := 5` is `i64`).
- **Integer conversions & comparisons:** Mixed integer types are allowed when one type can represent every value of the other. Comparisons accept any two integer types, and integer arguments automatically widen to wider parameters or unions.
- **Overload resolution:** Overloads are now resolved argument-by-argument rather than by total argument score, which may make some previously accepted calls ambiguous.
- **SIMD masks:** Masks now specify lane width explicitly (e.g., `simd[bool32, 4]`).

#### Memory, Ownership & Concurrency

- **No file-level mutable variables:** Top-level `name: T = value` is always a constant. Mutable state belongs in a `context`, or a `shared context` when shared across threads.
- **`Lock[T]` wraps protected data:** Locks now own what they guard (`with lock(count): count.value += 1`). Use `Lock[null]` to guard a section of code without a value.
- **Explicit allocation only:** No literal allocates memory: `[1, 2]` is an array and `{1: 2}` is a `fixmap`. Owners start empty with no allocation (`heap([])`, `heap("")`, `heap({})`), and using an uninitialized owner or view is an error. Creating an owner (or converting a view into one) always goes through `heap(...)` or `arena(a, ...)`, which copy.
- **Map key ownership & pointers:** A `&map` with `&str` keys now owns its keys, and `ptr(m[k])` points directly into the map.
- **Read-only strings:** `&strview` is strictly read-only, and text literals live in read-only memory.
- **In-place iteration:** Iterating with `for` over an array, list, or listview yields each element in place rather than a copy.

#### Syntax, Operators & Semantics

- **Negative indexing:** Only compile-time known negative indexes count from the end (`l[-1]`). Runtime negative indexes are out of bounds, as are negative positions passed to `insert`, `remove`, or `swap`.
- **Operator hooks:** Indexing, slicing, `for`, `with`, and key hashing now dispatch to `operator []`, `operator []=`, `operator [:]`, `operator for`, `operator next`, `operator with`, and `operator hash` (replacing `at`, `put`, `slice`, `iter`, `next`, `close`, and `hash`).
- **Operator precedence & evaluation order:** `not` now sits between `and` and `is` (as in Python), comparisons no longer chain, and subexpressions evaluate left to right, except that `+=` reads its target after the right side.
- **`assert` & `wait`:** `assert c, message` is now a statement that narrows types for subsequent code and reports what evaluated to false. `wait(t)` is now a function, and custom types opt in by declaring a `wait` for themselves.
- **`reverse` vs. `flip`:** `reverse` is only valid after `in` in a `for` loop (where the loop counter tracks each element's index). Use `flip(l)` to reverse a list.
- **Whitespace & formatting:** Function calls must place `(` directly after the callee with no space, while keywords require a space after them. Indentation may mix tabs and spaces when block structure doesn't depend on tab width, and text literals can span multiple lines.
- **Compiler queries (`@`):** Compiler intrinsics now use `@`: `@sizeof`, `@offset_of`, and `@can_assign`. Target checks like `@linux()` evaluate to a `bool` in any expression, not just `where`.
- **Keywords & shadowing:** `inf` and `nan` are now keywords. Variables cannot shadow visible constants or contexts. `ptr`, `print`, and `eprint` are built-in and cannot be redeclared.
- **`@here()` parameters:** Parameters defaulting to `@here()` can only be passed by name.

#### C Interop, Modules & Tooling

- **C strings:** `cstr` and `wstr` are now built-in types. Convert a `&str` for C using `cstr(s)` or `c_text(s)`; printing a `cstr` prints its text.
- **Module resolution:** Using an unimported module name now reports an error naming that module. Defining a local module with the same name as a standard library module only shadows it within your own files.
- **Panics:** Compiler-inserted runtime checks always call `core.panic`. Use `on_panic(f)` to run a handler before termination.
- **Compiler flags:** Flags intended for the C compiler now follow `-cc` (e.g., `flagc game.flg -cc vec.c -lm`).
- **Tests:** Only `func test_name()` with no parameters and no return value is treated as a test; other functions matching that name are treated as helpers.
- **Standard library behavior:** `os.output` now captures stderr alongside stdout (like `2>&1`), and `math` random numbers now share a single sequence across the entire program.
- **Diagnostics:** Compiler messages now say `expects` instead of `takes`, and color output is only enabled in a terminal (and always disabled when `NO_COLOR` is set).

### Renames & Moves

| 0.5 | 0.6 | Notes |
|---|---|---|
| `temp` | `tmp` |  |
| `&slice` | `&listview` |  |
| `reverse(l)` | `flip(l)` | `reverse` is now `for ... in reverse` only |
| `complement(b)` | `not b` |  |
| `Process.join` | `wait` |  |
| `core.open`, `core.create` | `fs.open_file`, `fs.create_file` | Moved to `fs` |
| `fs.remove`, `fs.rename`, `fs.walk`, `fs.modified` | `remove_file`, `rename_file`, `walk_dir`, `modified_time` | In `fs` |
| `os.load` | `os.load_library` |  |
| `json.parse` | `json.parse_json` |  |
| `utf8.count`, `utf8.valid`, `utf8.code` | `count_chars`, `valid_utf8`, `first_code` | In `utf8` |
| `math.min`, `max`, `clamp`, `abs`, `lerp` | core | Moved from `math` to core |
| `core.cores` | `os.cores` | Moved from core to `os` |

### Silent Breaking Changes

> The following changes compile without error in 0.6, so review existing code carefully when upgrading:

- **Raw byte layouts passed to C:** Because untyped integer literals are now `i64`, `values := [5, 3, 9, 1, 7]` has a different byte size than in 0.5. Annotate the type C expects explicitly: `values: array[i32, 5] = [5, 3, 9, 1, 7]`.
- **Runtime negative indexing:** Expressions like `l[(i - 1) % n]` when `i == 0` now halt the program instead of wrapping to the last element.
- **Compound assignment evaluation:** `z += f()` and `z = z + f()` now produce different results when `f` modifies `z`.
- **Read-only literals & unallocated owners:** Writing into a text literal now halts the program, as does growing an unallocated owner (such as the value of a newly inserted map key).
- **Double-free on `&map[&str, V]` keys:** Maps now own their `&str` keys. Code that previously freed those keys manually will now double-free them.
- **Union ABI compatibility:** Built-in type tags shifted, so unions containing `f32`, `f64`, or `IterationEnd` cannot cross boundaries between a 0.6 program and a 0.5 library.

### Performance

- **Faster compiler checks:** Type-checking the compiler itself uses 5% fewer instructions, and long `elif` chains now type-check in linear time.
- **Faster signed integer math:** Signed integer division and remainder by compile-time powers of two now lower to bit shifts: a loop of such divisions over `i64` runs 13× faster.

### Bug Fixes

- **Generics & type checking:**
  - Fixed generic functions called with swapped type parameters reusing the first instantiation, and fixed types containing `$T` falsely matching other types.
  - Fixed duplicate parameter names compiling, default values only being checked at call sites, and huge type sizes overflowing to 0.
  - Fixed assigning to a narrowed variable checking the right-hand side against the narrowed type.
  - Fixed two `extern` functions sharing a C symbol with different signatures passing the wrong types to C.
- **Collections & strings:**
  - Fixed updating an existing map key potentially rehashing the table and causing iterations that updated keys to lose updates.
  - Fixed float formatting to print only the necessary digits, fixed rounding in `fixed`, and fixed `add_char` to encode UTF-8 for any code point.
- **Compiler & backend:**
  - Fixed compiler index-out-of-bounds crashes and a QBE assertion failure on rv64 in large functions.
  - Fixed numerous false positives and missed bugs in `-memory`.
  - Improved error messages across the compiler.
- **Runtime, threading & OS:**
  - Programs now exit with the correct exit code and flush output after stdout failures, exits from C threads, C library aborts, `out_of_memory`, and inside `-shared` libraries.
  - Threads holding a `Lock` can now re-acquire it across library boundaries, and C threads calling an `export func` now clean up core allocations on exit.
  - **Networking & POSIX:** UDP on macOS now supports datagrams up to 65,507 bytes; closing a `Socket` unblocks reads waiting on other threads; `timeout(s, inf)` waits indefinitely; on Linux, `write_file` no longer leaks its file descriptor to child processes spawned on other threads.
  - **Windows:** `run` on `x.bat.` no longer goes through `cmd.exe`; `ready` with no files no longer spins the CPU; `sleep` under 1 ms now waits properly.

## 0.5.0

A release about reaching past the program: numbers in lanes of one register, libraries that a program loads and reloads while it runs, the functions of C with their types, other programs that run beside yours, UDP, and tests that run each in a process of its own. Structs, `switch` and signed indexes got faster, and Windows takes text in UTF-16 everywhere.

New
- `simd[T, n]`: n lanes in one register of 16 bytes, with operators that work on every lane, comparisons that give a mask `simd[bool, n]`, `select`, `any`, `all`, `sum`, and `min`, `max`, `abs` and `sqrt` on each lane. On x86_64 and arm64 they are instructions of the processor and the values stay in registers: a contact solver in 4 lanes runs at 1.46 ns per contact, next to the 1.36 of C with SSE, where one number at a time takes 5.3
- A lane is read and changed with a constant index, `v[2]`, a literal takes the type of its place and can shuffle lanes, and `T(x)` converts: a number to every lane, an array to a `simd` and back, and lane by lane between two `simd`
- `Name[a, b](x)` converts to a type with two parameters, like `simd[f32, 4](x)` and `array[f32, 4](v)`
- `clamp(v, low, high)` takes a `simd` and two numbers
- `flagc test` runs the tests of your files, every `func test_name()`, each one in a process of its own, as many at once as there are cores, so a failed `assert`, a crash or a test that never ends fails only that test. A test reads an empty input, its output and errors come back through a pipe, and a test whose `where` doesn't hold on the target is not built. The words after `--` choose the tests by name, `-timeout` gives the seconds each one can take, 10 by default and up to 2000000, and a test out of time says where it was, with the chain of calls. At the end it writes each test that failed, with its place, its exit code and what it wrote, and `3 passed, 1 failed`, and exits with 1 when one failed. `-o` keeps the program of the tests, that runs the test it names, for a debugger
- `@embed("file")` puts a file in the program as a `&strview` of static data, read when it compiles from the folder of the source file, its path a text literal with its escapes. The bytes go to the assembler with `.incbin`, so 1.5 MB compile in 0.06 s
- `-> never` says that a function never returns, like `panic` and `exit`. The code after a call to it can never run, it narrows like a `return`, so after `if data is FsError: panic(...)` the variable is the value, and on the right of `ifnull` or `iferror` it leaves the value without the `null` or the error: `port := parse_int(text) ifnull panic("not a number")`
- `a.len` of an array is its count, an integer literal like `sizeof`
- `at`, `contains` and `remove` of a `&map[&str, V]` take a `&strview` too, so `m["port"]`, `m[line[:4]]` and `remove(m, "port")` work
- `-shared` builds a library that a program loads while it runs, on Linux and macOS as on Windows: no `main`, its `export` functions are what it gives, and on Linux its contexts are initial-exec thread data and it links with `-fPIC -Wl,-Bsymbolic`. Its name is `a.so`, `a.dylib` or `a.dll` without `-o`
- A library starts on its own: the first time a thread calls one of its `export` functions, its contexts get their tags, and the first time of all its file variables. An `export func` of a program does the same for a thread that C starts, which saw its contexts without tags
- A library doesn't catch crashes, the program that loads it does, with the chain of its calls
- `load`, `symbol` and `close` in `os`, with `dlopen` and `LoadLibraryW`, a `Library` and a `LoadError` with the words of the system: `cannot load ./game.so: cannot open shared object file: No such file or directory`
- `tests/reload.flg`: a program builds two versions of a library, loads the first one, replaces it with the second and keeps its state
- `extern func(T) -> U`, the type of a function of C: a call through it passes structs the way C does, it crosses to C as a parameter, a field and a variadic argument, and the name of a C function, of an `extern` block or an `export func`, is a value of it. Typed callbacks, the loaders of Vulkan and OpenGL and the tables of COM need no `*bytes`
- A function of an `extern` block takes the name of C after `=`: `func send_rect(self: *bytes, sel: *bytes) -> Rect = "objc_msgSend"`, one signature for each way you call a C function
- `offset_of(T, field)`, the place of a field as an integer literal, like `sizeof`
- Programs that run beside yours, in `os`: `start(program)` gives a `Process` whose `input` and `output` are files, `done(p)` asks if it ended, `wait p` waits and gives its exit code, and `kill(p)` ends it. Writing to a program that ended is a failed write, not a signal that ends yours
- `ready(f, seconds)` and `ready(files, seconds)` say which files have something to read, waiting up to that long, and `ready` of `net` does it for sockets, servers and UDP
- `random_bytes(into)` fills bytes from the system, `getrandom`, `getentropy` or `BCryptGenRandom`, for keys and tokens
- `modified(path)` of `fs` and `Status.modified`, the time a file last changed, in seconds with their fractions
- UDP in `net`: `udp(port)`, `address(host, port)`, `send`, `receive` and an `Address` for IPv4 and IPv6
- `try_reserve` of a list, a text, a map and an `Arena` gives `NoMemory` when the system has no more memory, where the program stopped, and `reserve` takes a map and an `Arena` too
- `wstr(text)` and `temp(w)` turn text into the UTF-16 of Windows and back, and `windows_errno(code)` gives the errno of an error of Windows

Changed
- The operators of arrays are gone, except `==`: an array holds values, and arithmetic on lanes is a `simd`. `a + b` between two arrays now says so
- `abs` of a float clears the sign bit, like `fabs`, so it also takes the sign off a NaN
- On x86_64 a program whose code names `simd` needs x86-64-v2 (SSE4.2) and says so when it starts
- Arenas give pieces aligned to 16, and a stack slot aligned to 16 is aligned again: QBE could lay it out 8 bytes off after smaller ones. A `simd` in a tagged union goes at byte 16, so `simd[f32, 4]?` takes 32 and the `simd` is aligned there too
- `hash` of a `simd` is an error that says why, `simd[i32, 4] has no hash, its == answers each lane: use an array, array[i32, 4](v)`, so a map with `simd` keys says it first. So is the `==` of a struct, a union or an array that holds `simd`, and an `operator` between a `simd` and a number, that belongs to the language. An `operator` between a `simd` and a type of yours is yours, like `m * v` of a `Mat4`
- `select`, `any`, `all`, `sum`, `min`, `max`, `abs` and `sqrt` with a `simd` are the language's with their number of arguments and no module, or `math`. With other arguments a function of yours with that name is called, like a `max(v)` that gives the largest lane
- `never` is only what a function returns: a variable, a parameter or a member of a union cannot be `never`
- `not (x is T)` narrows, like the `else` of `x is T`
- An array literal takes its element type from a `*array[T, N]` or a `&slice[T]` through `ptr`, so a constant of integers can be a `&slice[u32]`: `words: &slice[u32] = ptr(SHADER)`
- `[...]` takes the one array or `simd` of a union, and `{k: v}` its one map, like `{...}` takes its one struct: `v: simd[f32, 4]? = [1.0, 2.0, 3.0, 4.0]`
- Your `main` is the `main` of C, so `break main` stops once, in your code, and nothing in the program can call `main` or take it as a value
- `panic`, `exit`, `out_of_memory` and `out_of_bounds` return `never`
- The tag of a union member is a hash of its type, the same in every program and library, where it was the id of that compilation: a union crosses between a program and a library it loads. The builtin types keep the first tags, `null` is still 0, and two types whose hashes meet can't be in one union
- A function whose `where` doesn't hold on the target is not checked, it's checked when you build for its system: code of one system can call helpers that only that system has
- The `where` of an `extern` block holds for each of its functions, not only for its library: compiling for Windows takes the Windows signature
- Two functions with the same parameters in one module are `declared twice`, also when they return different types or, in an `extern` block, call different symbols: no call could choose between them. An `extern` block dropped the second one without a word, and with different parameters they are overloads
- The name of a C function is a value of an `extern func` type, where it was an error, and the error of a call through a function value says `this func(i64) takes i64 here but the call gives i32`
- `wait x` of a value that is not a thread calls `join(x)`, so `wait p` waits for a `Process` and a type of yours can be waited too. A `Process` is waited once, like a thread: on Linux and macOS waiting a copy waited already stops the program
- On Windows text goes to the system in UTF-16: files, folders, the environment, the arguments, other programs, the messages of errors and the paths of the compiler take letters outside ASCII, where they went through the code page of the system. `rename` gives an errno, where it gave the code of Windows
- `run` and `output` of a command start `/bin/sh -c` or `cmd.exe /d /s /c` the way they start a program, so a program you run gets only its three files, also when another thread opens a file or starts another program at that moment: Linux opens pipes and sockets close on exec, macOS starts programs with `posix_spawn` and `POSIX_SPAWN_CLOEXEC_DEFAULT`, and Windows with `CreateProcessW` and the list of the three handles, where `_spawnvp`, `system`, `popen` and a `dup2` of the standard output were not safe with threads
- The parameters of an `extern func(...)` type and what it returns are checked where the type is written, like those of an `extern` function, and a `= "symbol"` is a C name of letters, digits, `_`, `.` and `$`, where any text went to QBE and failed there
- `-memory` warns about a thread that runs alone in a library, where nothing waits for it and the program may close the library while it runs
- `-memory` names the function as you wrote it, `release cannot release p`, where a C function with a symbol of its own was named `free`
- `test.sh` gives the program of a test the compiler in `FLAGC`
- gdb goes from the line of a `switch` on a union to the case that runs, the search for it is on the line of the `switch`
- QBE has fifteen more changes, forty-six in all: the class `v` and its operations for amd64 and arm64, with 16-byte pieces of `v` in the cut of small slots, whose lanes are read and written in the register, `cpuid`, slots of `alloc` laid out to keep 16 aligned, structs aligned to 16 on arm64, `extern thread` on arm64 and rv64, the offset of an address from the GOT added after it is read, copies of 4 bytes out of stack slots that are not a multiple of 8, its files opened with `_wfopen` on Windows, and the fixes below

Faster
- `v[i]` reads or writes one lane of a `simd` in its register, with one instruction on x86_64 and arm64, where it kept the `simd` in memory in all its function: a loop that sets a lane and then multiplies the whole `simd` is 4 times as fast, and one that reads two lanes 2.9 times. A shuffle in a literal, `sum`, `any`, `all` and the operations that go lane by lane, like `*` of `i64`, take the lanes the same way: a loop on the lanes of a `simd[i16, 8]` is 6.7 times as fast
- `x[i]` with a signed index costs about what it costs with `usize`: a negative index is turned around with two instructions and no jump, and the counter of a range that starts at a literal that is not negative is never negative, so `for i in 0..n` with `n: i64` indexes like `usize`. A loop over a million elements with an `i64` index takes 0.76 ms, it took 1.99
- A struct or array literal that gives its values in order puts small values together in a word only when they are all constants, which costs nothing, and writes a word with a computed value field by field, like a literal with names: positional literals take what named ones take, 24 ms where they took 66, and `json` parses as fast as before
- The inliner measures a function by what is left after its small slots are cut into registers, without the loads, stores and copies of small structs, and inlines up to 35: the integration of rigid bodies takes 155 ns per body, it took 400, 2.4 times C where it was 5.9, and the compiler builds itself with 1.4 % more instructions
- A `switch` on a union finds its case with a binary search on the tags, and compares up to 8 one after another at the end: walking a tree of 120 kinds of node is 10 % faster
- A copy out of a stack slot whose size is not a multiple of 8, a struct without fields of 8 bytes, goes 4 bytes at a time and doesn't wait for the stores that wrote it: the poses of a skeleton are 17 % faster

Fixed
- `x := f() iferror ""` and `ifnull ""` on a `&str` took the text made from the literal into a place that was not zero, so in a loop it wrote into the block of the round before and freed it twice
- An `operator +=` of a union that holds `&str` took the text that `+` made inside it and called itself until `flag: stack overflow`: text goes into text as text
- On Windows a parameter that comes on the stack, the fifth and the ones after it, was read as an integer, so an `f32` or `f64` there ended in a register of integers and the assembler refused the program
- `reserve` of a size that a 64-bit number can't hold wrapped around and wrote outside the list: more than the system can give at once is out of memory
- `accept` and `receive` with a timeout on Linux and macOS give `TIMED_OUT` when the time runs out, like a `Socket` did
- QBE on arm64 stopped with an assertion for a field of a context past 4 KiB, rv64 stopped with `no match for stores(s)` when a float went from a register to the stack and refused a shift of a `w` by a constant of 32 or more, and the register allocator stopped with `no more pm slots` with more than 64 values alive in a loop, like 64 floats or 16 `simd` on rv64, and arm64 with `invalid class` with more floats alive than its registers
- A positional literal whose fields share a word, like `Narrow{x, bump(ptr(x))}` with two `i32`, read `x` after `bump` changed it, so it gave another value than with names or with fields of 8 bytes
- `simd[f32, 4](m)` of a mask gave -1.0 for true on x86_64 and arm64, and `simd[u8, 16]([..., 300])` cut 300 to 44 where it is an error
- `start` with the standard input of yours closed gave the program no input

## 0.4.0

A release about threads, arenas, speed and failing well: a program uses every core with two words, `parallel` and `wait`, memory can be released all at once, with the same lists, text and maps as always, small functions and structs cost what they cost in C, and a program that fails says the chain of calls that led there. Flag still checks what it checked, the types, the errors that can't be dropped and `-memory`.

New
- `parallel f(x)` runs the call in a new thread and gives a `Thread[T]`, `wait t` waits for it and gives what `f` returned, and `done(t)` asks without waiting. The call is chosen like any other, the arguments are copied to the new thread, and the result can be text you own, an error to handle or a temporary, that `wait` takes into the scratch of the thread that waits. `parallel f(x)` alone on its line lets the thread run on its own, and `main` waits for it when it ends, before its deferred statements
- A thread you keep must be read, a function that can fail can't run alone, and `-memory` warns about a thread never waited, waited twice or used after `wait`, about a pointer to a local variable that leaves with a thread, also one that runs alone outside `main` or one sent through a channel, about a temporary that its `with scratch():` may release while a thread still uses it, and about using what you sent through a channel. `send` gives what the value owns, not its views
- `Lock`, that works at zero and is taken with `with lock(x.lock):`, `Channel[T, N]`, a bounded queue of at least one value that lives where you declare it, with `send`, `receive`, `close` and `for v in c`, and `cores()`
- Variables at the root of a file, `count: i32` or `names: array[&strview, 3] = ["a", "b", "c"]`, shared by every function and every thread. They start at zero or at a value the compiler knows, in the data of the program, so a table that never changes is not built again each time. One cannot have the name of a function of its module, like a constant
- `Arena`, a struct of core that starts empty and gives out pieces of big blocks. `arena(a, v)` copies a value into it and gives a pointer, like `heap(v)`, `arena(a, "text")` gives a `&str`, and `arena(a, [])`, `arena(a, [1, 2])`, `arena(a, {})` and `arena(a, {k: v})` build a list or a map that lives in the arena, with the type of the place where they land. `free(a)` releases everything and `clear(a)` releases everything and keeps the blocks, for the memory of each frame. A small allocation takes 76 instructions in an arena, and 400 with `heap` and `free`
- A `&str`, `&list` or `&map` that lives in an arena grows there, a text or a list in its place when it's the last piece of the block, and its `free` leaves it empty without releasing anything, so a function that frees what it gets works with any list
- `-memory` knows arenas: what lives in one is not a leak, using it after `free` or `clear` of its arena warns like a temporary after its `with scratch():`, also through a function, `free` of a pointer from an arena says `free cannot release boss, it lives in level, free(level) releases it`, and an arena that is never freed is a leak
- `-memory` warns about a copy of an `Arena`, a `Lock` or a `Channel` in use, also inside a struct, and about a function of yours that takes one by value: `this copies level, an Arena that may have given memory: the copy gives out the same blocks, use a pointer to it`
- `memset` with the C functions of core
- `inline func` and `inline operator` replace every direct call with the body of the function, whatever its size, also in each instance of a generic one. A recursive function, the `main` that starts the program, an `export` function and a C function cannot be `inline`, and the error of a recursive one points to the call that leads back
- A runtime error writes the chain of calls after its place, one line for each function of yours with the line where it's declared: `in parse_line, main.flg:9`. The library is left out, a function called again and again is one line with the count, after 20 lines the rest is counted, and an error in a thread writes the chain of that thread. When two threads fail at once, one report comes out whole
- A crash says what happened and writes the chain too: `flag: invalid memory access at 0x0`, `flag: stack overflow`, `flag: illegal instruction` and `flag: arithmetic error`, in any thread, also inside a function of C like `strlen`. On Linux and macOS a signal handler runs on a stack that each thread keeps for it, and on Windows a vectored exception handler. It asks for no memory and waits for no lock, so a crash inside `malloc` is told too. The exit code is 128 plus the signal, or the code of the exception on Windows
- `-debug` puts DWARF in the program, for gdb and lldb: the variables in their blocks, the types (structs, enums, tagged unions as variant parts, fat pointers, threads, function values), the variables of the files, the contexts as thread-local variables, the lines and the frames, and the names of your structs, enums and aliases as typedefs. A function that takes or returns a struct, a union, an array or a fat pointer is marked `DW_CC_nocall`, it doesn't pass them like C, so gdb doesn't call it. `break panic` stops at a runtime error. Nothing is inlined in it. On macOS it runs `dsymutil` and leaves `program.dSYM`
- `examples/threads.flg`, the Mandelbrot set drawn by a thread for each processor, and primes counted by workers that share a channel
- `examples/arena.flg`, the enemies of a level and the memory of each frame in two arenas

Changed
- A `context` belongs to each thread: a new thread starts with its contexts at zero and its own scratch memory, and the random numbers of `math` start again in each one
- `parallel` and `wait` are keywords
- `-memory` names the fields you wrote, `free cannot release level.boss`, where it named only the variable, `level`
- `print` formats all its values into one line and writes it at once, so the lines of two threads never mix. An `eprint` inside the `+=` of a value now comes out before the line that prints that value, and `write(f, value)` formats the value before the file takes it
- Files can be used from any thread: each one has a lock for writing and another for reading, so a thread waiting to read a connection doesn't stop the ones that write. A read, `flush()`, `exit` and a crash leave a file that another thread is writing to that thread, so a thread stuck sending stops nobody else
- On Windows a context takes room in the program file, thread data of Windows keeps its zeros there
- A Linux program links with `-lpthread`
- `&str`, `&list` and `&map` take 32 bytes: a fourth word, `arena`, says where their memory lives, zero for the heap. The views, `&strview` and `&slice`, stay at 16
- The scratch memory of the temporaries is an `Arena`
- Every function keeps a frame pointer, on x86_64 too, so the chain can be read: a program is about 1 % bigger
- A function whose frame can go past a page of stack touches each page as it lowers the stack, on Linux and macOS as on Windows, so a stack overflow always stops at the guard page and is reported. A frame bigger than the 4 KiB guard of a thread jumped over it, into the stack of another thread
- QBE has twenty more changes, thirty-one in all: thread data on Windows, its address read once per function on Windows and macOS, and the thread data that starts at zero kept out of the file on macOS, small slots cut into pieces that live in registers, a fix for riscv64, six for the chain of calls and the debugger, six that keep a long function linear, and five fixes of QBE itself
- Building the compiler takes 32 % more instructions: most of it is the work QBE and the assembler do on the inlined code, and the rest is the code of threads, arenas and the debugger. The compiler that comes out is faster, it checks the sources of 0.3 with 7 % fewer instructions

Faster
- A direct call to a small function is replaced by its body when the program is written, after `-memory`, so the warnings still name your functions. The parameters are still copies, a runtime error keeps its place, the stack doesn't grow, and a function whose calls were all inlined is not written to the program. A function with more than 4 KiB of variables is not inlined on its own, they would take room in the frame of every caller, and into a recursive function, whose every level keeps them, one with more than 32 bytes
- Small structs live in registers: QBE cuts a slot of 32 bytes or less whose address stays in the function into its pieces. `acc = acc + scale(V{1.0, 2.0}, 0.5)` in a loop of 100 million rounds runs in 0.11 s, it took 0.69 s, as fast as C with `-O2`
- A struct or array literal that gives its values in order puts its small values, numbers, `bool` and enums, together in words of 8 bytes and writes each word at once, so a copy reads it from one write and doesn't wait: a loop that appends `V{x, y}` of two `f32` to a list takes half the time, with two `i32` 2.5 times less, and `json` parses 4 % faster
- A constant whose value the compiler knows, an array or a struct of literals, of enum variants or of other such constants, is kept once in the read-only data of the program, and every use reads it: a lookup in `TABLE = [3, 1, 4, 1, 5, 9, 2, 6]` in a loop is 2.8 times faster
- Text literals with the same text share their data, and `print` no longer builds `stdout` on the stack, so long functions compile much faster: 20000 `elif`, or a switch of 20000 cases, take 5 times fewer instructions
- A long function compiles in a time and a memory that grow with its length. QBE keeps in a set of temporaries only its words that are not zero, where the sets of each block had a bit for every temporary of the function, and three of its walks no longer climb the whole dominator tree, as deep as a chain of `elif`. 20000 `elif` with a `print` each compile in 1.6 s and 0.4 GB, they took 8.1 s and 1.1 GB, and on a value known only when the program runs, 20000 compile in 2.8 s and 0.5 GB where 5000 took 4.9 s and 2.2 GB. A temporary defined in several places finds its phis through its definitions, not every instruction of the function, so 6000 copies of a struct in a row compile in 0.37 s

Fixed
- The `==` and `hash` that the compiler writes for a type, and the data of a text literal, could take the name of a function of the program, like `sv`, and the program didn't assemble
- A constant that names another constant read the local variable with that name where it was used
- `-memory` warned that a call may free memory it also reads through another argument when both were memory of contexts, and no argument was involved
- `-memory` took a field that comes after an array in a struct for an element of the array, and warned about memory that was fine
- `-memory` warned that memory may be freed already when an element freed in a loop was also kept in a heap block, like the text that each thread of a list gives, freed as you wait them one by one
- QBE for riscv64 stopped with `unimplemented` when a constant or a value on the stack went into a temporary that lives on the stack
- On Windows a function of Flag that C calls, like a callback, could change the floats that the C around it kept in `xmm6` to `xmm15`, which Windows has every function keep

## 0.3.0

A release about errors that say what happened and unions you handle with `switch`, with a standard library that is much faster and has one way to do each thing.

New
- `switch` over a tagged union names the types of its members: `case i32:`, `case A|B:`, `case f64, null:`. In each case the variable has that type, like after `is`, and the default gets the types no case named. A switch over a `bool` with `case true:` and `case false:` is complete
- Open slices, `x[a:]`, `x[:b]` and `x[:]`, on text, lists, slices, arrays and your types with a `len` field
- Structs and unions without their own `==` compare field by field, and get a `hash` the same way, so a struct with text fields works as the key of a map
- `m[k] += v`, and the other assignments with an operator, on maps and on any type whose `x[i]` gives a copy. A key that is not there counts as zero, and on a map the key is looked up once
- Errors with data, `type error BadLine:` with fields, are documented and work everywhere: `try`, `iferror`, `switch`, `print`
- `File` is in core: `stdin`, `stdout` and `stderr`, and `open`, `create`, `read`, `read_line`, `write`, `flush` and `close` for any file. `create(path, append = true)` writes at the end without emptying it, and `flush()` sends what waits in every file
- A `Socket` of `net` reads and writes like a file, with `read`, `read_line`, `write`, `flush` and `close`, and `timeout(s, seconds)` makes a slow read or write fail with the code `TIMED_OUT` on every system. A server is a `Server`, its own type, so a file, a server and a connection never go one where the other goes
- What the system refuses is an `FsError` with the code, what failed and the path, and printing it says all of it: `cannot open notes.txt: No such file or directory`. `net` fails with a `NetError` of the same fields: `cannot connect to example.com:80: Connection refused`. `NotJson` says where and why: `not JSON at line 3, column 14: expected ':' after the key`. With `errno()` your own C calls fail the same way
- A name you declare that core also declares, like `File`, `Integer` or `stdout`, is yours in your files, and the library keeps its own, shown as `core.File` in messages
- A field or an element of a value in a map changes in place, the key found once and added with a zero value when it is missing: `players[name].score += 10`, `pairs[a][b] += 1`. Passed where a pointer goes, `m[k]` is copied and put back after the call: `append(groups[k], v)`
- `words(text)` splits on spaces, tabs and line ends: `for w in words(text): counts[w] += 1`
- `append(list, items)`, `clear` and `reserve` for lists, `clear` for rings, `find_last`, `pad`, `view(bytes)`, `free(p)` for what `heap` gives, the `Integer` alias and `json.key(d, value)`
- A value goes into a union through the member it converts to: a `&str` into `&strview|i32`, a `&list[T]` into `&slice[T]?`, and `{}` or `{1, 2}` into a union with one struct, also `m[k] = {}`
- `a += b` on a `&strview` joins like `a = a + b`, and a `for` walks through a pointer to an array, a list, a slice or text
- `examples/grep.flg`, files line by line with the errors of each step

Faster
- The output is buffered: printing a million lines is 7 to 10 times faster, and `print` allocates nothing. It goes out line by line on a terminal
- `for c in text` is written by the compiler and is 57 times faster, `find` 39 times, floats print 6 times faster, `read_line` 4 times, `split` 3 times, counting words in a map 2 times, and `json.parse` 2 times. A line of 80 MB reads in 0.13 s, it took 3.2 s
- The compiler checks itself with half the instructions and builds itself with 38 % fewer: the overload a call chooses is remembered, and no code is generated to be thrown away
- Structs, unions and arrays bigger than 128 bytes are copied with `memcpy` and passed by address. A struct of hundreds of kilobytes passed by value compiled for minutes, now it's instant
- The `==` and `hash` that the compiler makes are one function per type, so big and nested structs compile at once
- A `context` takes no room in the program file, the tags of its unions are written when the program starts
- QBE is linear on big functions: a loop over an enum of 1500 variants compiles in 0.2 s, it took 37 s. Long chains are faster too: 20000 `elif` compile in 8 s, they took 38 s
- A run of `and` or of `or` is tested in one block after another, so what the left side narrowed is known once: 10000 terms compile in 3.5 s, they took 42 s and 1.8 GB
- The compiler uses less stack: blocks, expressions and types nest up to 500 levels (blocks were about 150), and chains of `elif`, `ifnull`, `iferror` or of one operator are not nesting
- A connection sends at once (`TCP_NODELAY`)

Changed
- `f(x[i])` with a pointer parameter, when `x[i]` gives a copy, puts the copy back with `put(x, i, v)` after the call, and without that `put` it doesn't compile: it changed a copy that nobody saw
- An enum without a value starts as the first variant you wrote, also when another enum declared some of its variants before, and two enums with all the same variants are an error: `type Paint = Color` gives one a second name
- A case of a switch over a union is a type, never a value or a variable, and a default that can never run is an error
- A deferred call that can fail doesn't compile, `defer _ = f()` drops the error on purpose, and a `with` whose `close` can fail is an error
- A type with its own `==` and no `hash` can't be the key of a map, declare its `hash` too
- The counter of a range loop and the index of `for i, x in` can't be assigned
- `arg_count`, `arg`, `write(fd, text)` and `os.read_line()` are gone: `args()` of `os`, `write(stdout, x)` and `read_line(stdin)`
- Files moved from `fs` to core, and `read_text_file` is `read_file`. `close(f)` gives nothing, so `with file:` works, and `flush(f)` gives the first write that failed since the last `flush`. A write that is interrupted or refused for now is tried again
- `stdout` and `stderr` keep the order of your calls, and every file sends what waits before the program waits to read and before another program runs. A program whose standard output could not be written ends with `flag: cannot write the standard output: ...` and the exit code 1
- `send` and `receive` of `net` are `write` and `read`, `NetError` is a struct with the code, and `CannotRun` is gone: `os.run` fails with `FsError`
- `os.run` and `os.output` take a `&slice` and give `i32|FsError`, and `output(command, into)` appends to your text and gives the exit code. On Windows `run` of a list refuses `.bat` and `.cmd`, `cmd.exe` would read their arguments again
- Files, connections and pipes of the library are not passed to the programs you run
- `get` is gone from maps and fixed maps, `m[k]` is the way. `json.text` gives `null` when the value is not a string, `json.quoted(text)` is a value for `+` and `print`, and `json.free` takes the document by pointer
- `write_file`, `append_file` and `change_dir` give `FsError?`, `fs.join` is `join_path`, `swap` takes any integer, `bits` any integer index and `hex` any integer, printing the bits of its size
- `parse_float` takes only decimal numbers, `inf` and `nan`, and `fixed` prints `0`, not `-0`
- Text is read with one UTF-8 rule: an overlong form, a surrogate or a code above U+10FFFF comes byte by byte in `for c in text`, `utf8.count` counts those pieces and `utf8.valid` agrees
- `print` computes all its values before it writes
- An error inside a generic of the library points at your call, with a note for the line in the library
- No type can be made from an empty literal (`wrap([])` into `array[$T, 2]`), `heap([])` still works
- `at` for a list, a slice, an array or text can't take an index that can be an integer
- A module with a `priv` function keeps that name for itself, so an exact public overload next to a `priv` generic wins
- Passing an empty function value stops the program at that call
- `for` over text belongs to the language, like over lists, so `iter` for text can't be declared
- `-memory` takes a free through an element as the free of all the elements, so freeing them in a loop or with `pop` doesn't warn, and freeing only some of them is not reported
- Type names in messages read like code, `func(i32, i32) -> bool`, and many messages say more about why

Fixed
- `m["a"] = show` with `show` overloaded, `return {1, 2}` into a `Point?`, and `(usize(0) as func())()` skipping the check of an empty function value
- `-memory` false positives: unions whose members keep a pointer in the same place, reading a whole file and printing its error, errors with data after `try`, `is` on a union like `&str|FsError`, and print, read a file, print
- On Windows a connection and a file could get the same number and share what waits to be sent
- Using `net` ignored `SIGPIPE` for the whole program and the programs it ran
- `is_dir` of a folder you cannot read, `file_size` of a FIFO (it waited forever), `remove` of a link to a folder, `walk` listing locked folders as files, `executable()` after `change_dir`, and `list_dir` and `walk` on macos-x86_64
- `rename` replaces an existing file on Windows too, and `output(command)` keeps every byte on Windows
- `os.output` couldn't tell a program that doesn't start from one that prints nothing
- An `eprint` inside your `operator +=` stopped the program inside core, and `out_of_memory` could call itself
- `build.sh` rebuilds QBE when one of its headers changes

What may still surprise you is in [Rough edges](https://github.com/FramaLuna/flag-lang/blob/v0.3.0/docs/Reference.md#rough-edges).

## 0.2.0

A release to make the language stable, with two new things: function values and `pass`.

New
- Function values: the name of a function is a value, with the type `func(i32) -> bool`. They go in variables, fields, arrays and arguments, and they are called like any function. There are no closures
- `pass`, a statement that does nothing, for a block that has to be empty
- A generic alias works in a parameter (`func get(x: Opt[$T])`), and `$T` also comes from inside a function type
- `sort(items, before)` sorts with your own order and `find(items, fits)` finds the first element that a function accepts
- `{k: v}` fills any type that has `put`, not only maps
- An array can be sliced directly, `values[0:2]`

Faster
- `x[i]` on lists, slices and text, and `for` over arrays, lists and slices, are written by the compiler instead of calling the library. A loop that walks a list by index or with `for` runs about 7 times faster, and the compiler checks its own code in two thirds of the time
- The IL that goes to QBE is smaller: no empty blocks, no jumps to the next line

Changed
- The keywords of the language cannot be used as names anymore
- A union always holds a real tag. Memory that you zero yourself is `null` for a union that has `null`, and it's not a value for a union that doesn't (a variable, a field or a literal still starts as its first member)
- In an assignment the right side runs first, so `l[0] = grow(l)` and `s += "x" + s` do what they say
- A statement that only makes a value (`x == 2`) and a variable that keeps an error nobody reads are errors
- `priv` in a file without a module hides the name from the other files, and the helpers of the library are `priv` now
- `as` doesn't turn a value into a union or a union into another of the same size
- An operator between two numbers of one type cannot be declared, `==` and `<` must return `bool`, and `operator +=` is only the one that prints
- `at` with an integer index cannot be declared for lists, slices, arrays and text, nor `iter` for lists, slices and arrays, and `at(list, i)` is gone: a pointer to an element is `ptr(list[i])`
- Code can nest about 150 blocks deep, and a chain of `elif` or of one operator can have about 300 parts. More than that is an error now, where 0.1.0 crashed a bit further on
- A type with parameters cannot have a block of fields inside, and `a.Type` needs `use a`
- Several things that compiled by accident are errors: a function declared twice, a constant and a function with one name, `x := []`, `0x_ff`, `1e5e3`, a call that returns nothing used as a value (also on the right of `iferror`: `x := load() iferror stop()`), assigning to a slice or to an element of a temporary, `defer x := 1`, variants of an enum at different indentations
- The counter of a `for` over a range with literal ends is not passed as a pointer on its own, write `ptr(i)`. A function that changed it made the loop index an array out of bounds without a check
- A `priv` function that fits a call wins over the ones that are not `priv`, so a function of yours with the name of a helper of the library no longer replaces it
- A `&str` given to C as a `cstr` is never grown: when it has no room for the zero it goes as a temporary copy. Growing it left the other copies of that text pointing to freed memory
- The slice of an `array[u8, N]` is a `&slice[u8]`, it was text
- A module of the library is the file of its name, `use json` loads `lib/json.flg`
- The signature of a C function is checked where it is declared, and a fat pointer cannot be a parameter of one
- When two overloads tie, the one that takes its arguments through a shape like `&slice[$T]` wins over a bare `$T`
- `json.parse` takes exactly JSON, `fs.walk` doesn't follow links to folders, and several messages of runtime errors say more (`slice 4:2 is out of bounds, length 6`)

Fixed
- More than a hundred bugs: the compiler crashing or hanging on code it didn't expect, programs reading the wrong member of a union, `defer` and loops losing track of what a variable holds, text appended to itself, constants that name a field, wrong results in `fs`, `json`, `os` and the printing of floats, and many messages that pointed at the wrong place or didn't say what was wrong
- On macOS, a function with more than 32 KiB of locals could store a 64-bit number as 32 bits. It was a bug of QBE for Apple ARM64, and it made `-memory` never end on a struct bigger than 4096 bytes
- The memory checker: it reports the memory of a `&ring`, the free of a temporary and the real place of a free, and it no longer invents warnings in functions with many allocations

What may still surprise you is in [Rough edges](https://github.com/FramaLuna/flag-lang/blob/v0.2.0/docs/Reference.md#rough-edges).

## 0.1.0

The first release of Flag, to try the language. It is not ready for production yet.

- `flagc` for Linux x86_64, macOS arm64 and Windows x86_64, a single file with the standard library inside
- The standard library: core, `fs`, `os`, `json`, `net`, `math`, `utf8`, `bits`, `ring` and `raylib` (raylib only for Linux x86_64)
- `-memory`, the memory checker at compile time
- The docs: [Overview](https://github.com/FramaLuna/flag-lang/blob/v0.1.0/docs/Overview.md), [Reference](https://github.com/FramaLuna/flag-lang/blob/v0.1.0/docs/Reference.md) and [Library](https://github.com/FramaLuna/flag-lang/blob/v0.1.0/docs/Library.md)

What may surprise you is in [Rough edges](https://github.com/FramaLuna/flag-lang/blob/v0.1.0/docs/Reference.md#rough-edges).
