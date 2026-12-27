# Code signing policy

**Now:** Asmora's programs are not signed. An application to SignPath Foundation, which signs open
source programs for free, is being prepared. Until a release says that it is signed, compare the
file with `SHA256SUMS.txt` of the release.

**Once SignPath Foundation has accepted Asmora:** free code signing provided by
[SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).
Windows then shows "SignPath Foundation" as the publisher.

## What is signed

`asmora.exe`, `asmorac.exe`, `asmora-lsp.exe`, `asmora-link.exe`, `uninstall.exe` and the installer
`asmora-VERSION-setup.exe`. Each has the product name `Asmora` and the version of its release.

Not signed: `nasm.exe`, which belongs to the [NASM](https://www.nasm.us) project and is in the
download as it came from there (its checksum is in `tools/nasm/SHA256SUMS`), and the programs that
you make with Asmora.

## Where the programs come from

Only from the source in <https://github.com/BarisTheDeveloper/Asmora>, built on a computer of GitHub
by `.github/workflows/release.yml`. The build makes the compilers twice and stops if they differ.
What comes back signed has to be the same program, byte for byte, apart from the signature
(`docs/RELEASING.md`).

## Who does what

| Role | Who |
|---|---|
| Authors, who may change the source | [BarisTheDeveloper](https://github.com/BarisTheDeveloper) |
| Reviewers, who check what others send in | [BarisTheDeveloper](https://github.com/BarisTheDeveloper) |
| Approvers, who allow each signature | [BarisTheDeveloper](https://github.com/BarisTheDeveloper) |

Every release is approved by hand. Parts of Asmora are written with the help of AI (Claude); the
author is responsible for all of it.

## Privacy

This program will not transfer any information to other networked systems unless specifically
requested by the user or the person installing or operating it.

* `asmora add`, `install` and `update` download packages with Git from GitHub when you start them.
  GitHub then sees your request, as for any download
  ([GitHub's privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)).
* Building, running, the language server and the installer use no network. There are no statistics
  and no automatic updates.
* A program made with Asmora does what its author wrote.

## What the installer changes

Its window shows, before it starts, the folder (Program Files, or one that you choose), the entry in
`PATH` and the extension for VS Code; you can turn off the last two. It also adds Asmora to *Installed
apps* of Windows.
`uninstall.exe` or *Installed apps* takes all of it away again.

## Something is wrong?

Tell us at <https://github.com/BarisTheDeveloper/Asmora/issues> if a signed file does something it
should not.
