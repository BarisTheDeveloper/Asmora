# Astra for beginners

From nothing to a program of your own. You need no other language first.

## Install

`INSTALLATION.md` has all of it. In short: extract the ZIP file, double-click `install.cmd`,
open a new terminal (the Windows key, then type `terminal`) and check:

```powershell
astra --version
```

## The first project

```powershell
astra new hello
```
```powershell
astra run hello
```

The first line makes a folder:

```
hello\astra.toml        name and settings of the project
hello\src\main.ast      the program
hello\src\greeting.ast  a second file that it uses
```

The second compiles it and starts it: `Hello, Astra!`

Open `src\main.ast` in an editor (Notepad will do; VS Code is better, `EDITOR_SETUP.md`). To
begin with, one file is enough; replace what is in it by this:

```astra
#use std.io

process main() {
    io.println("Hello, Astra!");
}
```

* `#use std.io` gets the part of the standard library that reads and writes.
* `process main()` is where every program starts. `process` is Astra's word for a function.
* `io.println(...)` prints a line. A statement ends with `;`.

Change the text, save, and `astra run hello` again. To get the program itself, for others or to
double-click:

```powershell
astra build hello --release
```

It is `hello\build\release\hello.exe` and needs nothing else, not even Astra.

A small program does not need a project. A file `test.ast` is started with
`astra run test.ast`.

## A bit more

```astra
#use std.io

process main() {
    io.print("Your name: ");
    String name = io.read_line();
    if (name == "") { name = "stranger"; }
    for (Int i = 1; i <= 3; i++) {
        io.println("${i}. Hello, ${name}!");
    }
}
```

The folder `examples\beginner` has fifteen programs, one for each subject, in an order for
reading: variables, calculating, `if`, loops, functions, structs, text, lists, pointers,
errors, several files, the library, packages. Start one with

```powershell
astra run examples\beginner\02_variables.ast
```

then change it and see what happens.

## The standard library

```astra
#use std.math
#use std.string
```

and then `math.max(3, 8)`, `string.to_upper("astra")`. Every function is in `STDLIB.md`.

## A package from GitHub

Somebody else's code, for which you need [Git](https://git-scm.com):

```powershell
astra add OWNER/REPOSITORY
```

in the folder of your project; then `#use NAME` in the source. `PACKAGES.md` has the rest, and
`examples\beginner\15_github_package` shows how to make one.

## When the compiler complains

It says what is wrong, where, and with a number:

```
error[E0101]: type mismatch
  --> src/main.ast:4:15
   |
 4 |     Int age = "fifteen";
   |               ^^^^^^^^^  expected Int, found String
```

Line 4, place 15: a text where a whole number belongs. Some
tips:

* Begin with the **first** error. The others are often only a result of it.
* `undefined variable`: a typing mistake, or it was declared in another block `{ }`.
* `syntax error` at the start of a line: often the `;` of the line before is missing.
* A warning does not stop you, but it is usually right.

And when the program stops while it runs:

```
astra: index out of bounds
```

There is no element with that number: the first one has 0, so the last of four has 3. Others are
a division by 0, a number that became too large, and the use of a pointer that is `null`.

## Where to go on

| | |
|---|---|
| `LANGUAGE_SPEC.md` | the whole language, exact |
| `STDLIB.md` | the library |
| `PACKAGES.md` | packages |
| `EDITOR_SETUP.md` | VS Code: errors while you type, completion |
