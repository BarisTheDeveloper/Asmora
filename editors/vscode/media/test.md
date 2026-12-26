## A test is a small program

`tests\add.asmo`

```
#use "../src/lib.asmo"

process main() {
    io.println(lib.add(1, 2));
}
```

`tests\add.expected` has what it prints:

```
3
```

Every test is in the test panel (the flask at the left), with a button beside its `main`.
