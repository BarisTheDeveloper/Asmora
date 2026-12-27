# Your first steps with Asmora

For people who have never written Asmora, or anything else.

## Get it

Download the installer from <https://baristhedeveloper.github.io/Asmora/>. Everything is in it.

1. Start it and press *Install*. Windows asks for permission: *Yes*. If it warns that it does not know
   the program: *More info*, *Run anyway*.
2. Open a **new** terminal: the Windows key, type `terminal`, Enter. Then check:

```powershell
asmora --version
```

It answers `asmora 1.4.0` and some more. If it does not, or if you have the ZIP file or do not want to
install anything: `INSTALLATION.md`.

## The first program

A program is a text file whose name ends in `.asmo`. Make a file `first.asmo` with an editor
(Notepad will do; VS Code is better, `EDITOR_SETUP.md`) and write into it:

```asmora
// Every program starts in `main`.
process main() {
    io.println("Hello, world!");
}
```

Run it, in the folder where the file is (`cd` and the path of the folder goes there):

```powershell
asmora run first.asmo
```

```
built build\first.exe (ir backend)
Hello, world!
```

The first line is from Asmora: it has made a real Windows program, `build\first.exe`, which
runs without Asmora, on other computers, too. The second is from your program. Change the text
between the quotes, save, and run it again.

What you see there:

* `process main()` is where every program starts. A `process` is a function: a piece of
  program with a name.
* `{` and `}` stand around what belongs to it.
* `io.println(...)` writes a line. `io.print(...)` writes without ending the line.
* `;` ends every statement.
* `//` starts a remark for people. Asmora does not read it.

## A bit more

```asmora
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

They are in the folder `examples\beginner` of Asmora. Each one is short, shows one thing, and can
be run and changed. Copy the folder to a place of your own first.

| File | What it shows |
|---|---|
| `01_hello.asmo` | writing a line |
| `02_variables.asmo` | `Int`, `Float`, `Bool`, `String`, `let`, `const` |
| `03_numbers.asmo` | calculating, `std.math`, rounding |
| `04_text.asmo` | `"Hello ${name}"`, joining and searching text |
| `05_input.asmo` | asking the person at the keyboard |
| `06_decisions.asmo` | `if`, `else`, `&&`, `\|\|`, `!`, `switch` |
| `07_loops.asmo` | `for`, `while`, `for each`, `break`, `continue` |
| `08_functions.asmo` | functions of your own |
| `09_arrays.asmo` | a fixed number of values |
| `10_lists.asmo` | a list that grows |
| `11_maps.asmo` | finding a value by a name, counting words |
| `12_structs.asmo` | values that belong together, and methods |
| `13_enums.asmo` | a few values with names |
| `14_files.asmo` | writing and reading a file |
| `15_modules.asmo` | a program of two files (with `shapes.asmo`) |

What each of them writes is beside it, in the file that ends in `.expected`. For
`05_input.asmo` that is what happens when nobody answers.

Then go on in `examples\beginner\topics`. It has a longer program for each subject, and those
that are not above: `10_pointers.asmo`, `11_errors.asmo` (what to do when something fails),
`14_local_package` and `15_github_package`.

## When something is wrong

**Before the program runs**, Asmora checks it and says where the mistake is:

```
error[E0101]: type mismatch
  --> oops.asmo:2:15
   |
 2 |     Int age = "fifteen";
   |               ^^^^^^^^^  expected Int, found String
```

`oops.asmo:2:15` is the file, the line and the column. The `^` point at the place, and behind
them is what is wrong: an `Int` was wanted and a text stands there. Start with the first
error; the ones below it can be consequences. A warning does not stop you, but it is
usually right.

**While it runs**, a mistake that nobody could see before stops the program with a message,
for example the sixth value of an array that has three:

```
asmora: index out of bounds
```

The others are `division by zero`, `integer overflow` (a number too large for an `Int`),
`null pointer dereference` and `use after delete`.

Mistakes that everyone makes at first:

| Written | Meant |
|---|---|
| `io.println("Hi")` | `io.println("Hi");` with a `;`. Asmora notices it at the next word, so it may point at the line below |
| `if (x = 5)` | `if (x == 5)`: one `=` stores, two compare |
| `xs[3]` for the last of 3 values | `xs[2]`: positions start at 0 |
| `7 / 2` for 3.5 | `7 / 2.0`: two `Int`s give an `Int`, here 3 |
| a name that is `undefined` | a typing mistake, or it was declared in another block `{ }` |

## A project of your own

When a program becomes larger, let Asmora make a folder for it:

```powershell
asmora new game
```
```powershell
asmora run game
```

```
game\asmora.toml        name and settings of the project
game\src\main.asmo      the program
game\src\greeting.asmo  a second file that it uses
```

To give the finished program to others:

```powershell
asmora build game --release
```

It is `game\build\release\game.exe` and needs nothing else, not even Asmora.

## A package from GitHub

Somebody else's code, for which you need [Git](https://git-scm.com). In the folder of your
project:

```powershell
asmora add OWNER/REPOSITORY
```

then `#use NAME` in the source. `PACKAGES.md` has the rest, and
`examples\beginner\topics\15_github_package` shows how to make one.

## Further

* `EDITOR_SETUP.md`: errors while you type, in VS Code
* `STDLIB.md`: everything that is there already
* `LANGUAGE_SPEC.md`: the exact rules
* `PACKAGES.md`: using what others have written
