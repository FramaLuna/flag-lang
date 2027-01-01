# Examples

Complete programs written in Flag. Save one as a `.flg` file and start it with `flagc run`.

## Hello

A hello world that takes a name from the command line.

```sh
flagc run hello.flg ada
```

@hello@

## Count words

Reads a text file, counts its words in a map and prints the ten most used.

```sh
flagc run words.flg book.txt
```

@words@

## Search a file

A small grep. It copies the lines that contain a word to another file, with their line numbers.

```sh
flagc run grep.flg error server.log found.txt
```

@grep@

## Time a program

Runs another program and prints its exit code and how long it took.

```sh
flagc run stopwatch.flg ls -l
```

@stopwatch@

## Read JSON

Parses an inventory in JSON, checks the type of each field and adds up what the stock is worth.

@inventory@

## Serve HTTP

An HTTP server on a TCP socket that counts its visits. Open `http://127.0.0.1:8080` while it runs.

@server@

## Shapes in a union

Circles, rectangles and triangles in one tagged union. A `switch` finds the area of each, and overloaded operators sort and print them.

@shapes@

## Errors with data

Loads a configuration and reports what went wrong with typed errors, using `try`, `iferror`, `trust` and `switch`.

@errors@

## A generic stack

A stack for any type, a function that picks its version with `where`, and a sum over arrays of any length.

@generics@

## Custom iterators

Overloads `for`, `next` and `reverse` to loop over Fibonacci numbers and steps of any size.

@iterators@

## Commands as functions

A table of commands where each entry holds the function that runs it.

```sh
flagc run callbacks.flg total 3 4 5
```

@callbacks@

## State in a context

Prints a tree of files and keeps the indentation in a `context`, so no function has to pass it along.

@context@

## Arenas in a game

Two arenas: one lives as long as the level and the other is cleared on every frame.

@arena@

## Particles in lists

Moves 10,000 particles with one list per field, the layout of data-oriented design.

@particles@

## Mandelbrot with SIMD

Draws the Mandelbrot set as text, four points at a time. It also builds for WebAssembly.

@mandelbrot@

## Threads and channels

Draws the Mandelbrot set with one thread per processor, then counts primes with workers that read from a channel.

@threads@

## Sort with C

Calls `qsort` from the C library and gives it a comparison function written in Flag.

@sorting@

## A bouncing ball

Opens a window and draws on the GPU. Hold the mouse to pull the ball and press space to change its color.

@ball@
