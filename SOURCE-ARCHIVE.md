# Source-only recovery for 0.1.11

The canonical editable checkout is `main` in `Master1C8/corruption-of-champions-translator`.
The archival build used `585cf53fae7ff06e251b121d8ea9d0dc27541463`. GitHub independently restored all 46 paths at this revision, including file modes and Git blob hashes.

## Restore the delivered packages

The [maintainer-only recovery draft](https://github.com/Master1C8/corruption-of-champions-translator/releases/tag/untagged-ce8ab7e25b2d745b0726) contains the exact delivered bytes.
Authenticate to GitHub as a maintainer, then download the required assets into a scratch directory.

```sh
gh release download source-recovery-0.1.11-585cf53 --repo Master1C8/corruption-of-champions-translator --dir restored-release
shasum -a 256 restored-release/*
```

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| `CoC1-Translator-macOS-arm64-0.1.11.zip` | 134400191 | `35647545719999294be0f2cfcb41a352efeae8c92e4fd052ecc9bdfa8a23fd4c` |
| `CoC1-Translator-Windows-x64-0.1.11.zip` | 175564216 | `3d5c97d5e8890bda199823ffddc0ab9d7799c22e40463b63c5badfd0f0074066` |

All listed assets were downloaded from the draft and independently verified by size, SHA-256, and archive integrity.

## Rebuild

Use the [documented build steps](ARCHIVE.md) with the current editable checkout.
Fresh Ruffle, translator and both platform installer builds passed with the pinned toolchain.
Existing runtime and visual acceptance remains tied to the delivered artifacts and their recorded environments.
