# chimera: the first chimera

One tool, `chimera_find`, with two hearts taken from retired projects that were once the usual choice:

- **Lunr 2.3.9** (last release 2020; the search behind MkDocs, GitBook and Antora sites): what is *in* the files. Inverted index, BM25 ranking, English stemming, stop words, typo and prefix search, its own query syntax.
- **fuzzaldrin 2.1.0** (the fuzzy matcher of GitHub's Atom editor, archived with Atom on 2022-12-15): what the files are *called*. `lurcli` finds `bin/lur-cli.js`.

Lur's own tissue (`index.js`) joins them: one query goes to both, a typo or a Korean word ending (`문서` → `문서를`) gets a second chance in Lunr, and both scores become one ranking with line numbers.

```
node bin/lur.js --root <folder> --plugins chimera
```

```json
{ "query": "plugn capability", "under": "docs", "limit": 10, "names_only": false }
```

- Declares only `read`. Files the person blocked are never read or named; sensitive files are read quietly and mark the session when they are named in a result.
- Text index: files up to 1 MB, at most 1500 files and 8 M characters, kept in memory until a file changes. Binary and large files are listed by name only; the result counts what was skipped.
- Plain ES2017 with no modules but its own, so it is meant to run on every host. Run so far: Node only.

Where the hearts came from and what changed: [ORIGINS.md](../../ORIGINS.md) (addresses, checksums, copyright), every changed line in [PORT-CHANGES.diff](PORT-CHANGES.diff), the license texts in [licenses/](licenses/). `plugin.json` lists the same under `origins`, so `lur_plugins` shows them. Why these two: [docs/CHIMERA.md](../../docs/CHIMERA.md).

Tests: `node plugins/chimera/test/run.js` runs Lunr's own 487 tests on the copy, compares the fuzzaldrin copy with 5,832 answers of the original, and checks the tool through the body.
