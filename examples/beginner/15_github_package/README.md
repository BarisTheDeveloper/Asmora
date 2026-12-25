# A package from GitHub

There is no list of Astra packages yet, so this example uses one of your own: the folder
`14_local_package\greetings`. You need a GitHub account and [Git](https://git-scm.com).

**1. Publish the package.** Make an empty public repository called `greetings` on GitHub.
Then, in a copy of `14_local_package\greetings`, with your name for `OWNER`:

```
git init
git add .
git commit -m "greetings 1.0.0"
git tag v1.0.0
git push https://github.com/OWNER/greetings.git HEAD:main v1.0.0
```

The tag is the version that others get.

**2. Use it.** In this folder:

```
astra add OWNER/greetings
astra run
```

It prints `Hello, GitHub!`. `astra add` wrote the package into `astra.toml` and the exact
commit into `astra.lock`; keep both in your repository. Whoever gets your project runs
`astra install` and has the same version. More: `docs/PACKAGES.md`.
