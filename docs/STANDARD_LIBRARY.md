# Runtime interface of generated code

The standard library is described in [STDLIB.md](STDLIB.md). This file keeps what
the compilers' output calls directly. The runtime is freestanding: it talks to
`kernel32` and has no CRT.

`io.print`, `io.println`, `io.eprint` and `io.eprintln` are part of the language.
The printer is chosen from the static type, so nothing is boxed or inspected at
run time. `eprint*` switches the output target for the duration of the call.

Runtime entry points generated code may call (stable ABI, C-free):

```
asmora_print_str(rcx = ptr, rdx = len)
asmora_print_int(rcx = value)
asmora_print_bool(rcx = 0/1)
asmora_print_char(rcx = byte)
asmora_print_float(xmm0 = double)
asmora_print_nl()
asmora_str_eq(rcx = a, rdx = alen, r8 = b, r9 = blen) -> rax = 0/1
asmora_set_target(rcx = 1 stdout / 2 stderr)
asmora_div_zero()                 ; message on stderr, exits 101
asmora_halloc(rcx = bytes) -> rax ; behind `new`
asmora_hfree(rcx = ptr)          ; behind `delete`
asmora_panic()                    ; message on stderr, exits 101
```

Integer `/` and `%` are compiled to a guarded sequence: a zero divisor calls
`asmora_div_zero`, a divisor of `-1` negates instead of dividing, and only then
`idiv` runs. Float division is untouched IEEE-754 arithmetic, so `x / 0.0`
produces `inf`/`nan` and prints as such.

Float output uses six fractional digits with trailing zeros trimmed and
switches to scientific notation outside `[1e-4, 1e15)`. It is not a shortest
round-trip formatter, and it does not localise decimal separators.
