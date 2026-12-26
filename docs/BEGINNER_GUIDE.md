# Your first steps with Astra

For people who have never written Astra, or anything else.

## Get it

You have a file `astra-0.15.0-windows-x64.zip`. Everything is in it.

1. Right-click it, *Extract All*.
2. In the folder `Astra` that this makes, double-click `install.cmd`. It installs for you
   only and needs no administrator.
3. Open a **new** terminal: the Windows key, type `terminal`, Enter. Then check:

```powershell
astra --version
```

It answers `astra 0.15.0` and some more. If it does not, or if you do not want to install
anything: `INSTALLATION.md`.

## The first program

A program is a text file whose name ends in `.ast`. Make a file `first.ast` with an editor
(Notepad will do; VS Code is better, `EDITOR_SETUP.md`) and write into it:

```astra
// Every program starts in `main`.
process main() {
    io.println("Hello, world!");
}
```

Run it, in the folder where the file is (`cd` and the path of the folder goes there):

```powershell
astra run first.ast
```

```
built build\first.exe (ir backend)
Hello, world!
```

The first line is from Astra: it has made a real Windows program, `build\first.exe`, which
runs without Astra, on other computers, too. The second is from your program. Change the text
between the quotes, save, and run it again.

What you see there:

* `process main()` is where every program starts. A `process` is a function: a piece of
  program with a name.
* `{` and `}` stand around what belongs to it.
* `io.println(...)` writes a line. `io.print(...)` writes without ending the line.
* `;` ends every statement.
* `//` starts a remark for people. Astra does not read it.

## A bit more

```astra
#use std.io

process main() {
    io.print("Your name: ");
    String name = std.io.read_line();
    if (name == "") { name = "stranger"; }
    for (Int i = 1; i <= 3; i++) {
        io.println("${i}. Hello, ${name}!");
    }
}
```

`#use` gets a part of the standard library, here the one that also reads. Every function of it
is in `STDLIB.md`.

## The examples, in order

They are in the folder `examples\beginner` of Astra. Each one is short, shows one thing, and can
be run and changed. Copy the folder to a place of your own first.

| File | What it shows |
|---|---|
| `01_hello.ast` | writing a line |
| `02_variables.ast` | `Int`, `Float`, `Bool`, `String`, `let`, `const` |
| `03_numbers.ast` | calculating, `std.math`, rounding |
| `04_text.ast` | `"Hello ${name}"`, joining and searching text |
| `05_input.ast` | asking the person at the keyboard |
| `06_decisions.ast` | `if`, `else`, `&&`, `\|\|`, `!`, `switch` |
| `07_loops.ast` | `for`, `while`, `for each`, `break`, `continue` |
| `08_functions.ast` | functions of your own |
| `09_arrays.ast` | a fixed number of values |
| `10_lists.ast` | a list that grows |
| `11_maps.ast` | finding a value by a name, counting words |
| `12_structs.ast` | values that belong together, and methods |
| `13_enums.ast` | a few values with names |
| `14_files.ast` | writing and reading a file |
| `15_modules.ast` | a program of two files (with `shapes.ast`) |

What each of them writes is beside it, in the file that ends in `.expected`. For
`05_input.ast` that is what happens when nobody answers.

Then go on in `examples\beginner\topics`. It has a longer program for each subject, and those
that are not above: `10_pointers.ast`, `11_errors.ast` (what to do when something fails),
`14_local_package` and `15_github_package`.

## When something is wrong

**Before the program runs**, Astra checks it and says where the mistake is:

```
error[E0101]: type mismatch
  --> oops.ast:2:15
   |
 2 |     Int age = "fifteen";
   |               ^^^^^^^^^  expected Int, found String
```

`oops.ast:2:15` is the file, the line and the column. The `^` point at the place, and behind
them is what is wrong: an `Int` was wanted and a text stands there. Start with the first
error; the ones below it can be consequences. A warning does not stop you, but it is
usually right.

**While it runs**, a mistake that nobody could see before stops the program with a message,
for example the sixth value of an array that has three:

```
astra: index out of bounds
```

The others are `division by zero`, `integer overflow` (a number too large for an `Int`),
`null pointer dereference` and `use after delete`.

Mistakes that everyone makes at first:

| Written | Meant |
|---|---|
| `io.println("Hi")` | `io.println("Hi");` with a `;`. Astra notices it at the next word, so it may point at the line below |
| `if (x = 5)` | `if (x == 5)`: one `=` stores, two compare |
| `xs[3]` for the last of 3 values | `xs[2]`: positions start at 0 |
| `7 / 2` for 3.5 | `7 / 2.0`: two `Int`s give an `Int`, here 3 |
| a name that is `undefined` | a typing mistake, or it was declared in another block `{ }` |

## A project of your own

When a program becomes larger, let Astra make a folder for it:

```powershell
astra new game
```
```powershell
astra run game
```

```
game\astra.toml        name and settings of the project
game\src\main.ast      the program
game\src\greeting.ast  a second file that it uses
```

To give the finished program to others:

```powershell
astra build game --release
```

It is `game\build\release\game.exe` and needs nothing else, not even Astra.

## A package from GitHub

Somebody else's code, for which you need [Git](https://git-scm.com). In the folder of your
project:

```powershell
astra add OWNER/REPOSITORY
```

then `#use NAME` in the source. `PACKAGES.md` has the rest, and
`examples\beginner\topics\15_github_package` shows how to make one.

## Further

* `EDITOR_SETUP.md`: errors while you type, in VS Code
* `STDLIB.md`: everything that is there already
* `LANGUAGE_SPEC.md`: the exact rules
* `PACKAGES.md`: using what others have written
