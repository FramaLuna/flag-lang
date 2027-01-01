# Flag

This is the compiler for the Flag programming language, my own language, a mix of ideas from lots of programming languages.

[Website](https://flag-lang.org/) · [Documentation](https://flag-lang.org/docs/) · [Downloads](https://flag-lang.org/docs/Installation)

## Quick example

```flag
type error NotFound:
    name: &strview

func index_of(names: &listview[&strview], name: &strview) -> i64|NotFound:
    for i, n in names:
        if n == name:
            return i
    return NotFound{name}

func main():
    names := ["bob", "alice"]
    for name in ["alice", "ada"]:
        found := index_of(ptr(names), name)
        switch found:
        case i64:
            print(name, " is at ", found)
        case NotFound:
            print("there is no ", found.name)
```

Run it with `flagc run`:

```sh
flagc run example.flg
```

```text
alice is at 1
there is no ada
```

## Features

- Python-like syntax
- Statically typed
- Built for Data-Oriented Design (lots of features for data structure definitions)
- Manual memory management with `defer`, no garbage collector, and arenas that release everything at once, with the same lists, text and maps
- Optional memory safety at comptime with the `-memory` flag (makes compiling slower)
- Built-in testing with `flagc test`
- Errors as values that can carry data, handled with `is`, `try`, `trust`, `iferror` or a `switch`, and a dropped error doesn't compile
- Tagged unions, narrowed by `is` and by the cases of a `switch`, and fat pointers built into the syntax
- Structs compare and hash themselves, so they work as map keys
- Per-thread state with `context`, initialized on the main thread before `main`. Use `inherited` to give child threads a copy or `shared` for one instance across all threads.
- Threads with `parallel f(x)` and `wait(t)`, a `Lock[T]` that wraps what it guards and works at zero, and bounded `Channel`s
- Generics support
- Function and operator overloading, with `where` to choose an overload at compile time
- SIMD support
- C ABI FFI to interop with other languages (both ways), with typed C function values, and shared libraries that a program loads and reloads while it runs
- A standard library: text, lists, maps, files, folders, other programs, JSON, TCP, UDP, windows, GPU drawing, images, fonts, sound and game controllers
- Support for Linux, macOS, Windows, Android and Wasm
- And more

## Documentation

- [Overview](docs/Overview.md): a tour of the language
- [Library](docs/Library.md): every function of the standard library
- [Reference](docs/Reference.md): the exact rules, the limits, and how the compiler works
- [Backend optimizations](docs/Backend.md) covers SIMD, bounds checks and the optional build cache.
- [Examples](examples): small programs showing language features

The compiler carries the documentation of its version. `flagc -docs` prints the folder that holds it, so it works offline and always matches what you installed:

```sh
grep -n '^## ' "$(flagc -docs)/Reference.md"
```

## Installation

Download the archive for your system from [releases](https://github.com/FramaLuna/flag-lang/releases):

| Platform | Archive |
| --- | --- |
| Linux (`x86_64`) | `flag-0.10.0-linux-x86_64.tar.gz` |
| Linux (`arm64`) | `flag-0.10.0-linux-arm64.tar.gz` |
| macOS (`arm64`) | `flag-0.10.0-macos-arm64.tar.gz` |
| macOS (`x86_64`) | `flag-0.10.0-macos-x86_64.tar.gz` |
| Windows (`x86_64`) | `flag-0.10.0-windows-x86_64.tar.gz` |

Unpack it and add its `bin` folder to your `PATH`:

```sh
tar -xzf flag-0.10.0-linux-x86_64.tar.gz
export PATH="$PWD/flag-0.10.0-linux-x86_64/bin:$PATH"
flagc -version
```

`flagc` is a single file with the standard library embedded inside it. You also need a C compiler; see [Requirements](#requirements).

- **macOS:** if the system says it cannot check the developer, run:
  ```sh
  xattr -d com.apple.quarantine flag-0.10.0-macos-arm64/bin/flagc
  ```
- **Windows:** unpack the archive the same way from the MSYS2 shell, or with `tar -xzf` in PowerShell.

For diagnostics, hover, and go-to-definition in your editor, see [flag-lsp](https://github.com/FramaLuna/flag-lsp).

## Requirements

`flagc` turns your code into assembly and links it with a C compiler, so you need one installed:

- **Linux:** `gcc` or `clang`, usually already installed (`sudo apt install gcc` on Debian and Ubuntu).
- **macOS:** the Xcode Command Line Tools (`xcode-select --install`).
- **Windows:** `gcc` from [MSYS2](https://www.msys2.org); in its UCRT64 shell, run `pacman -S mingw-w64-ucrt-x86_64-gcc`.

If your C compiler is not called `cc`, set the `CC` environment variable (for example, `CC=gcc`). [Zig](https://ziglang.org) works on all three systems with `CC="zig cc"`, and can also cross-compile for the other two.

## Build from source

Clone the repository with git and run `build.sh`. Besides the C compiler from [Requirements](#requirements), it only needs `gzip` and `cmp`; on Windows, MSYS2 has `gzip`, and `cmp` comes with `diffutils`.

```sh
git clone https://github.com/FramaLuna/flag-lang.git
cd flag-lang
./build.sh
```

The compiler ends up in `build/flagc` (`build/flagc.exe` on Windows).

For repeated checks, run `build/flagc src -check -cache build/flag-cache`.
For a project with tests, `flagc test src -cache .flag-cache` can reuse
[deterministic passes](docs/Backend.md#incremental-tests). For the compiler's
own suite, `./test.sh build/flagc -cache build/test-cache` can reuse diagnostics.
The [cache guide](docs/Backend.md#incremental-compilation) explains which
edits can reuse work. The [benchmarks](tools/bench/README.md) measure
compile time and compare generated code with C.

On Windows, run it from the MSYS2 UCRT64 shell with `CC=gcc`. `build.sh` uses `cmp` to check that the compiler built by itself emits the same code twice.

## Website

After `./build.sh`, install [Pandoc](https://pandoc.org/) and run these commands
from the repository root.

```sh
build/flagc run website/main.flg
python3 tests/website.py
```

Preview it with `npx serve build/site`. Addresses have no `.html`, so the files
need a server that adds it, as GitHub Pages does. The generator runs the programs in
[website/examples](website/examples) and checks their output before inserting
them into the home page and the [quickstart template](website/Guide.md). The download
links in a local preview work once the matching archives are public.

Every program in [examples](examples) needs a section in
[website/Examples.md](website/Examples.md), which becomes the **Examples** page.
Links to other sites get the ↗ icon from a single rule in
[common.css](website/assets/common.css).
Pointing at a feature, or tapping it, opens a card with an explanation and a
program from [website/features](website/features), which the compiler checks.
Run `python3 tests/website.py . google-chrome` to include the browser checks
that run on pull requests and before deployment.

In the docs, press **/** or **Ctrl K** (**Cmd K** on macOS) to search by topic,
function name or code. Use the arrow keys and Enter to open a result. The
index loads on the first search. Search for a version such
as `0.10` to open its release notes. **Show all chapters** opens the full manual.

The generator writes one HTML file for the home page and one per chapter.
Each file includes the styles, fonts, logo, syntax highlighting and controls, and
asks the browser to draw it all at once, so the text never changes its font.
[navigate.js](website/assets/navigate.js) downloads a page when you point at its
link and swaps the content in place, so the screen never goes blank. Browsers
without the Navigation API, or with JavaScript off, load each page normally.

For search engines, each page gets a description from its first paragraph and a
canonical address. `sitemap.xml` lists every page except the full manuals, which
repeat the chapters and ask not to be indexed. The icon is a PNG file because
Google does not show SVG icons or ones embedded in the page.

The site publishes the Markdown from `flagc -docs` alongside the HTML.
The **View Markdown** link opens the current chapter or the whole manual.
Agents can use `build/site/llms.txt` to read a single chapter for that version.

The [website workflow](.github/workflows/website.yml) publishes to GitHub Pages
when you publish a stable release. A tag, a draft or a pre-release leaves the
site alone. To publish a design change, run **website** from **main** in GitHub
Actions. Both paths use the latest published stable tag for the compiler,
documentation, installation instructions and changelog. The build checks
every download against the assets of that release.

## Status

Flag is **not** a production-ready programming language, so it can have big breaking changes.

Except for the lexer (`src/lex.flg`), which is the base of the code style, all of the code in the compiler was rewritten by AI.

## Contributing

If you have cool ideas to make the language better, open an issue and I may add them.

You can also open pull requests, and I will review them. Just make sure to open an issue first and link it from the pull request.

You can use AI, just make sure to use a good frontier model, and review what it writes or have another model review it before publishing.

