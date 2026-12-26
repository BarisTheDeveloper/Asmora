## Packages

`owner/repository` for one on GitHub, `../name` for a folder beside this project. It is written into
`asmora.toml`, and then:

```
#use name

process main() {
    name.something();
}
```

Your own library is a package as soon as it is on GitHub with a tag like `v0.1.0`.
