<p align="center"><img src="assets/lur-logo.png" alt="Lur" width="240"></p>

# Lur

**One MCP server, more choices. The person decides what is on; the AI sees only that.**

**Use it as ground to grow your own MCP server.** Write one plugin file; Lur keeps the boundary for you: the root folder, the person's rules, session marks, and "data, not instructions" on every result.

Lur is a small MCP frame with a guarded plugin boundary. The body speaks MCP and keeps the safety rules (root folder, the person's rules, session marks, "data, not instructions"); every tool comes from a plugin that says first what it does (read, write, net) and gets only that. The first plugin, `document`, lets AI apps (Claude Desktop, Claude Code and other MCP clients) read local documents: HTML, SVG, text, Excel (.xlsx) and Hangul (.hwpx), with citation addresses that can be checked later. The second, `chimera`, is a **chimera**: one find tool whose hearts come from retired projects that were once the usual choice, Lunr (full-text search) and Atom's fuzzaldrin (fuzzy file names) ([docs/CHIMERA.md](docs/CHIMERA.md), [ORIGINS.md](ORIGINS.md)). It needs **Node.js 18 or newer and nothing else**: no packages, no install step (the body itself is about 115 KB).

*Lur* is Basque for earth, the soil things grow in. The mole works underground so that other people's projects can grow above it; since 0.0.6 it wears the parts of the chimera (a goat's horns, bat wings, a goat and a snake beside it). Lur comes from *Urtzi* (the sky), the browser project it started from. Until 0.0.4 it was called UACA (Urtzi Aide Context Adapter).

> Status: **0.0.6**, a prototype. Expect breaking changes before 1.0 (see [ROADMAP.md](ROADMAP.md)).

## Build your own plugin

```
node bin/lur-cli.js new my-tool              # plugins/my-tool: plugin.json, index.js, test/run.js, README.md
node plugins/my-tool/test/run.js              # passes as made
node bin/lur.js --root <folder> --plugins my-tool
```

The new plugin has one read-only tool, `mytool_count_words`, that reads through the body's gate. Change it from there. The rules a plugin lives by: [docs/PLUGIN.md](docs/PLUGIN.md).

## Editions

| Edition | What is in it | Size |
|---|---|---|
| **Core** (`lur-core-<version>-source.zip`, `Lur-Core-<version>.cmd`) | The body, the example `folder` plugin, the `chimera` find plugin, `lur-cli new`, tests and docs (no pictures). Start here to build your own MCP. | about 0.56 MB unpacked, 0.25 MB as .cmd |
| **Full** (`lur-full-<version>-source.zip`, `Lur-Full-<version>.cmd`) | Core plus the `document` plugin (Urtzi document reading with checkable citations) the desktop test view and the logo pictures. | about 2.2 MB unpacked, 2 MB as .cmd |

`Lur-Core-<version>.cmd` (Windows, Node.js 18+): double-click runs the tests; `Lur-Core-<version>.cmd --unpack <new folder>` copies the source out.

## Principles

1. **Show less.** A map first (outline, key sentences, addresses), then only the ranges that are needed.
2. **The AI proves it.** A claim without an `urtzi://` address that resolves does not pass.
3. **Memory knows when it is stale.** Notes live with their evidence and say so when the source changes.
4. **Say what was not seen.** Skipped parts, truncation and unreadable files are reported, not hidden.

And for safety, by default: reads stay inside `--root`; the person's rules can block or mark files; nothing is written without `--memory`; the web is read only for sites the person allowed; every document text in a result is marked as data, not instructions.

## Run

```
node bin/lur.js --root <documents folder>
```

| Option | What it does |
|---|---|
| `--root <folder>` | The only folder the agent may read (symlinks are followed and checked). |
| `--plugins a,b` | Which plugins or parts are on: `document` (default), `folder` (example), or parts such as `document.sheet` or just `sheet`. Document parts: `read`, `formats` (always), `search`, `sheet`, `web`, `extras`, `memory`, `plan`. |
| `--plugin-dir <folder>` | Another folder to find plugins in. |
| `--memory <folder>` | Lets parts that declare `write` on (document: memory and schedule proposals, `log.jsonl` and `plan.jsonl` only). |
| `--rules <rules.json>` | The person's rules: file grades, leases, web sites, plugins switched off (default `<memory>/rules.json`). |
| `--font <file>` | (document) Measure with a font file's widths, so line breaks match the Urtzi app. |
| `--max-bytes <n>` | Largest file or inline document (default 2000000). |

### Claude Desktop

```json
{
  "mcpServers": {
    "lur": {
      "command": "node",
      "args": ["C:\\path\\to\\lur\\bin\\lur.js", "--root", "C:\\Users\\me\\Documents"]
    }
  }
}
```

### Claude Code

```
claude mcp add lur -- node /path/to/lur/bin/lur.js --root /path/to/documents
```

## The person's side

Things only a person may do (accepting notes, granting leases, confirming schedule items, switching plugins off) are on the command line, never tools:

```
node bin/lur-cli.js rules <rules.json> init --root <folder>
node bin/lur-cli.js rules <rules.json> grant web.fetch --scope example.com --for 1h
node bin/lur-cli.js rules <rules.json> off document.web | deny net
node bin/lur-cli.js plugins
node bin/lur-cli.js memory <folder> list | accept n3 | reject n4
node bin/lur-cli.js plan <folder> list | confirm <id>
```

Checking an answer in the original: the AI gives the addresses its answer rests on, and the person runs

```
node bin/lur-cli.js verify <urtzi://address…> --role 값 --role 행 --role 열 --role 단위 --text
```

The same command line also renders, outlines and checks documents without an AI (`render`, `outline`, `report`, `resolve`, `search`, `snapshot`, `check`). Address format: [plugins/document/docs/ADDRESS.md](plugins/document/docs/ADDRESS.md).

## Layout

```
bin/       lur.js (server), lur-cli.js (the person's command line)
boot/      reads plugin declarations, chooses, hands each part its gates
kernel/    MCP over stdio, tool registry, argument checking
policy/    root guard, rules, session taint, provenance, the web gate
host/      node.js; windows/ (Windows' own JS engine, Chakra: written, not yet run)
plugins/   document (Urtzi document reading: core, lib, engine, parts), folder (example)
docs/      ARCHITECTURE, PLUGIN, HOSTS, MCP, RULES (Korean for now)
```

## Develop

```
node test/run.js           # body tests, then every plugin's tests; no packages
node scripts/measure.js    # size and start-up against budgets
node scripts/es2017.js     # the body is plain ES2017 with no host globals
```

Contributions are welcome under the DCO: sign each commit with `git commit -s`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

I made Lur with **Claude Duet**. Thank you, Claude Duet, for supporting this project with credits.

Lur includes code from two retired projects, both under the MIT License, with their license texts in full in [plugins/chimera/licenses/](plugins/chimera/licenses/):

- **Lunr 2.3.9** by Oliver Nightingale ([lunrjs.com](https://lunrjs.com)): the full-text search in `chimera_find`, with its own tests.
- **fuzzaldrin 2.1.0** by Joshaven Potter and GitHub Inc. (the fuzzy matcher of the Atom editor): the file-name search in `chimera_find`.

[ORIGINS.md](ORIGINS.md) is the full list: the exact package addresses and checksums, every file with its checksum on both sides, the lines Lur changed ([PORT-CHANGES.diff](plugins/chimera/PORT-CHANGES.diff)), where Lur itself came from (UACA 0.0.2 and [Urtzi](https://github.com/Dongchan999/Urtzi)), where the pictures came from, and the pages behind the candidate table. Anything not checked is marked *unverified* there. `lur_plugins` shows the same origins to the AI app.

## License

Apache License 2.0. Copyright 2026 Dongchan Shin and Lur contributors. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
Derived from [Urtzi](https://github.com/Dongchan999/Urtzi).

[한국어 안내](README.ko.md)
