# Quickstart

Write a program, run it, then build a native executable. You’ll need [Flag and a C compiler](Installation.md).

## Write a program

Save this as `hello.flg`. Execution starts in `main`.

@hello@

## Build an executable

Pass `-o` to keep the binary. Run it directly from your terminal.

```sh
flagc hello.flg -o hello
./hello
```

On Windows, use `hello.exe` as the output name and run `.\hello.exe`.

## Where to go next

- [Learn the syntax](Overview.md#variables-and-assignments) with variables and assignments.
- [Manage memory](#manage-memory) with a growable list and `defer`.
- [Find a function](Library.md) in the standard library.

# Manage memory

Use `heap` for a list that grows at runtime. Put `defer free` next to the allocation so every normal exit from the scope releases the list.

@names@

## Who owns the data?

The list owns its storage. Each entry is a view of a string literal, so freeing the list is enough. Keep the list alive while you use a view into its storage.

## Check your changes

Delete the `defer` line and ask the compiler to check for leaks. Put the line back and run the check again.

```sh
flagc names.flg -check -memory
```

See [arenas](Overview.md#arenas) to release many allocations together and [the memory checker](Reference.md#the-memory-checker) for the limits of the check.

# Read a file

Create a file named `notes.txt` containing `Hello from a file` in the directory where you’ll run the command.

@files@

## Handle both results

`read_file` returns owned bytes or an `FsError`. The early return handles the error. From there, Flag knows that `data` holds bytes. `view(data)` reads them as text without making a copy.

Rename the file and run the program again to see the failure path.

See [file operations](Library.md#reading-and-writing-files) and [error handling](Overview.md#error-handling).

# Handle errors

This example accepts ports from 1 to 65535. Return a typed error for invalid input and let the caller choose a fallback.

@errors@

## Choose a policy

The first value passes through. For the second, `iferror` supplies port 8080. Use [`try`](Overview.md#try) when the caller should receive the error. Use [`switch`](Overview.md#switch) to inspect the rejected number.

# Use SIMD

A `simd[i32, 4]` value holds four integers. Multiplication works on matching pairs of lanes.

@simd@

## Sum the products

`a * b` produces four values. `sum` adds them into a single result, the dot product of the two vectors.

See [loading from a list](Overview.md#simd) and [the SIMD rules](Reference.md#simd).

# Start a thread

Use `parallel` to start a function on another thread. Keep its handle and call `wait` to collect the result.

@threads@

## When to wait

Do independent work between `parallel` and `wait` to let the two threads overlap. This example waits immediately so you can see how the result comes back.

See [sharing data](Overview.md#synchronization) and [thread primitives](Library.md#threads).
