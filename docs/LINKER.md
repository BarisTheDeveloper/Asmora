# The linker of Asmora

`linker/asmora-link.asmo` is a linker for Windows x86-64, written in Asmora. It makes the
executable out of the objects that NASM writes, so that nobody who uses Asmora needs
Microsoft's linker or the Windows SDK. `bash tools/build_linker.sh` makes
`build/self/asmora-link.exe`.

## Use

`toolchain.conf` says which linker the compilers start. An Asmora download names this one;
a checkout names Microsoft's if `tools/setup_toolchain.py` finds it, or this one with

```bash
python tools/setup_toolchain.py --link build/self/asmora-link.exe
```

It takes the options that the compilers and `tools/build_compiler.sh` give to Microsoft's
linker, on the command line or in a file (`@FILE`):

| Option | Meaning |
|---|---|
| `FILE.obj` | an object |
| `kernel32.lib` | accepted; the functions of kernel32 are known without it |
| `/OUT:FILE`, `/ENTRY:NAME` | needed |
| `/STACK:RESERVED[,USED]` | bytes; 1 MiB without it |
| `/SUBSYSTEM:CONSOLE` or `WINDOWS` | `CONSOLE` without it |
| `/NOLOGO /BREPRO /NODEFAULTLIB /LIBPATH /INCREMENTAL /PDBALTPATH` | no effect |
| `/DEBUG /PDB` | a warning: no `.pdb` is made |

Any other option or library is an error. Exit code: 0, or 1 with `asmora-link: error: ...`
and no output file.

## What it does

1. Reads each object: sections, symbols, relocations. Every number is checked against the
   length of the file before it is used. `.debug*`, `.drectve` and sections that are marked
   as removed are left out.
2. Leaves out what nobody needs: a section that is marked as a COMDAT stays only if something
   that stays refers to it. Everything else stays, and the section of the entry point.
3. Joins sections of the same name; `.bss` goes behind the variables with values in `.data`,
   and `X$Y` goes into `X`, in the order of the `Y`.
4. Names that no object has must be functions in its list of kernel32 (`KERNEL32` in the
   source). Each gets a slot in the import address table and a jump to it. A new function
   that the runtime uses has to be added there; the suite links the runtime and the NASM
   compiler with it, so forgetting that is found.
5. Gives the sections their places: `.text .rdata .data` others `.rsrc .reloc`, 4096 bytes
   apart in memory and 512 in the file.
6. Copies the bytes and applies the relocations `ADDR64`, `ADDR32NB` and `REL32` to
   `REL32_5`. An `ADDR64` also goes into `.reloc`, because the program may be loaded
   anywhere (`/DYNAMICBASE`, `/HIGHENTROPYVA`, `/NXCOMPAT` are always on).
7. Writes the headers. The time in them is 0, so the same objects make the same file.

The runtime depends on three properties: the symbol `__ImageBase`; at most two writable
sections besides `.rtbuf` (`hp_data` in `runtime/heap.asm`), which is why `.bss` is joined
with `.data`; and the resource section with the manifest that makes UTF-8 the code page.

## Why programs are small

Each function of the runtime starts with `FUNC name` (`runtime/unicode.asm`), which gives it a
section of its own, a COMDAT. So a program has the functions that it can call, and imports what
those need of Windows: `hello.exe` has 4,608 bytes instead of the 19,456 of version 1.1.0.
Microsoft's linker does the same (`/OPT:REF`). For that to be right

* no function may run on into the next one: `tests/check_runtime.asmo` looks for it;
* what a function does only after another one was called should be reached through a pointer
  that the other one sets, as `rt_sink` (`__capture`, `__fmt_float`), `hs_back_at` (`__catch`)
  and `hs_arena_at` (`__arena`): a program without the other one then has neither.

The functions of an imported module are no COMDATs: the compilers leave out those that nothing
calls before they write any assembly (`docs/STAGE11.md`, "Linking"). So `#use std.fs` alone costs
nothing, and a program that writes a file has 8,192 bytes.

The compiler written in NASM includes `unicode.asm` too, with a `FUNC` of its own that makes no
sections: it needs all of it. The runtime is assembled without `-g`, because NASM 3.02 crashes
when it writes line numbers for many sections out of several files.

## Not supported

COMDATs that may be there more than once (only `comdat=1` of NASM is known), common and weak symbols, 32-bit addresses, resources in more than one
object, other libraries and DLLs, debug information. The first ones are errors with a
message; NASM writes none of them for Asmora. Without a `.pdb` a debugger shows no source
lines: for that, name Microsoft's linker in `toolchain.conf`. With this linker the
compiler does not make line tables either.

## How it is checked

The section `self-dist` of the test suite links the runtime, both compilers and the linker with itself, and
gives it damaged objects. The whole test suite also passes with it as the linker in
`toolchain.conf`. Numbers: `STAGE15_BENCH.txt`.
