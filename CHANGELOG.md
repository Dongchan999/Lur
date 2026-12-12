# Changelog

## 0.0.6 — 2026-12-12

Goal: **the first chimera.** Take the living heart of a retired project that was once the usual choice, keep it as it was, and join hearts from several projects in one Lur plugin.

- New plugin `chimera` (off unless chosen: `--plugins chimera`), one read-only tool `chimera_find`: file names through **fuzzaldrin 2.1.0** (GitHub Atom's fuzzy matcher; Atom archived 2022-12-15) and file contents through **Lunr 2.3.9** (full-text search, last release 2020), joined by Lur's own code into one ranking with matching lines. A typo in a longer word is forgiven, a Korean word finds the same word with a particle (`문서` → `문서를`), and Lunr's own query syntax works when written. Declares only `read`; blocked files are never read or named; a sensitive file named in a result marks the session.
- The hearts are copies of the npm packages with two small changes (ORIGINS.md). Lunr's own 18 test files (487 tests) run on the copy, unchanged, through a small stand-in for mocha and chai; the fuzzaldrin copy is compared with 5,832 recorded answers of the original.
- `ORIGINS.md`: where every piece of borrowed code came from, its license, version, and what changed. NOTICE names the MIT code included. `docs/CHIMERA.md`: the candidate list (retired, MIT checked in the license file, once standard), with what was and was not checked.
- Core edition: no pictures (the `assets/` folder is only in the full edition and the repository), and now holds the `chimera` plugin.
- `scripts/es2017.js` also checks `plugins/chimera` (index.js and the hearts).
- **Every source shown.** `ORIGINS.md` is the one full list: the exact npm addresses with sha1 and sha512 checksums, the copyright lines as the packages write them, every ported file with its SHA-256 on both sides, `plugins/chimera/PORT-CHANGES.diff` with every changed line, Lur's own roots (UACA 0.0.2 with its checksum, Urtzi MCP 0.9.4), where the pictures came from, and the pages behind the candidate table. What could not be checked is marked *unverified*. Each ported file's head names its source address and checksum; `test/lunr/SOURCE.md` says where Lunr's tests came from. The chimera tests check the ledger against the files.
- **New logo: the chimera mole** (horns, bat wings, a goat and a snake, with LUR), given by the author. It is `assets/lur-logo.png` at the top of the README, with `lur-mascot.png` (256×256) and `lur-head-64.png` cut from it. The 0.0.5 sprout mole is kept as earlier art in `assets/earlier/` (`lur-sprout-logo.png`, `lur-sprout-mascot.png`, `lur-sprout-head-64.png`). Still only in the full edition and the repository.
- `plugin.json` may list `origins` (name, version, license, copyright, source, files); `lur_plugins` and `lur-cli plugins` show them, so the AI app and the person both see where a plugin's code came from. `chimera_find` names its hearts with their licenses. README: a Credits section (출처 in Korean), which also says Lur was made with Claude Duet and thanks it for supporting the project with credits.
- The 0.0.6 plan for running on other engines (macOS JXA, built-in SQLite, built-in OCR) was dropped before any code was written.

## 0.0.5 — 2026-12-12

Goal: **a name of its own.** UACA is now **Lur** (Basque for earth: the ground other people's MCP servers grow from). Nothing else changes in behaviour.

- Renamed: commands `lur` and `lur-cli` (files `bin/lur.js`, `bin/lur-cli.js`); body tools `uaca_info` → `lur_info`, `uaca_plugins` → `lur_plugins`; the body's reserved prefix is `lur_`; plugin schema `uaca.plugin/1` → `lur.plugin/1` (folder schemas `lur.folder-list/1`, `lur.folder-text/1`); `serverInfo.name` is `lur`.
- Environment variables: `UACA_HOME` → `LUR_HOME`, `UACA_TEST_ALLOW_PRIVATE` → `LUR_TEST_ALLOW_PRIVATE` (`URTZI_TEST_ALLOW_PRIVATE` still works).
- Files: `Lur-Core-<version>.cmd`, `Lur-Full-<version>.cmd`, `lur-core-<version>-source.zip`, `lur-full-<version>-source.zip`, `Lur-Test.cmd`; the Windows host is `host/windows/LurHost.cs` and `lur-chakra.cmd`. The .cmd payload marker is `LUR_PAYLOAD_START`; temporary folders start with `Lur-`.
- Kept as they were: the document plugin's `urtzi_` tools, `urtzi://` addresses and `urtzi.*` schemas, and the rules file `urtzi.rules/1` (shared with the Urtzi app).
- New: `assets/lur-core-logo.png` (top of the README), `assets/lur-mascot.png` (256×256) and `assets/lur-head-64.png` (64×64). The mascot artwork is not under the Apache License, like the names (see NOTICE).
- Plugins made with 0.0.4's `uaca-cli new` need two edits: `"schema": "lur.plugin/1"` in plugin.json, and `bin/lur.js` with `LUR_HOME` in test/run.js.

The entries below keep the old name.

## 0.0.4 — 2026-12-12

Goal: **anyone can grow their own MCP server from UACA.**

### Added
- `uaca-cli new <name> [--dir <folder>] [--prefix <x_>]` writes an empty plugin (plugin.json, index.js, test/run.js, README.md) whose test passes as made: one read-only tool, `<prefix>count_words`, through the body's read gate, plain ES2017. It refuses bad names, the `uaca_` prefix, a prefix already in use, and an existing folder (nothing is overwritten).
- **Core edition**: `uaca-core-<version>-source.zip` and `UACA-Core-<version>.cmd`, without the document plugin and the desktop test view. The .cmd extracts the same way as the full one; it runs the tests, or copies the source out with `--unpack <new folder>`.
- English plugin spec, [docs/PLUGIN.md](docs/PLUGIN.md); the Korean one is now `docs/PLUGIN.ko.md`. README.md (English) and README.ko.md gain "build your own plugin" and the two editions.

### Changed
- Body tests no longer assume the document plugin is installed, so the core edition runs them as they are.

## 0.0.3 — 2026-12-12

Goal: **a safe MCP frame, with everything else as plugins.** UACA keeps to what it does differently from the Urtzi app (the MCP side); document reading becomes the first plugin.

### Structure
- The body is `bin/`, `boot/`, `kernel/`, `policy/`, `host/` (about 100 KB). It no longer knows documents: `core/`, `lib/`, `engine/` and the old plugin files moved to `plugins/document/` (`parts/`, `cli.js`, `test/`, `docs/`). `engine/` is still byte-for-byte as before.
- **Direction reversed.** The policy no longer calls core to read documents; plugins ask the policy through gates (`ctx.files`, `ctx.allow`, `ctx.net`). The web fetch and its address guard moved from `lib/web.js` to `policy/net.js`.
- The body uses only a `host` object (`host/node.js`), with its own `host/path.js` that answers like Node's path (win32 and posix).

### Added
- **Plugin spec** `uaca.plugin/1` ([docs/PLUGIN.md](docs/PLUGIN.md)): `plugin.json` is read as data before any code runs; each part declares `read`, `write`, `net`; a part gets only the gates it declared; `write` needs `--memory`; tool names must start with the plugin's prefix; `uaca_` is the body's; leases a plugin did not declare are refused; `readOnlyHint` and `openWorldHint` are set by the body; `hosts` keeps a plugin off on hosts it does not support.
- `--plugin-dir <folder>` and `--plugins plugin.part`.
- Body tools `uaca_info` (version, host, parts on, rules, session, limits) and `uaca_plugins` (installed plugins, each part on or off and why, declaration problems).
- The person can switch plugins off: `rules.json` gains an optional `plugins: {off, deny}` field, applied at start and on every call; `uaca-cli rules … off|on|deny|undeny`, `uaca-cli plugins`.
- Example plugin `plugins/folder` (`folder_list`, `folder_read_text`): ES2017, no `require`, runs on any host. Off unless chosen.
- `scripts/es2017.js`: checks that the body is ES2017 syntax with no host globals (13 files, 0 findings).
- **Windows' own JS engine (Chakra), written but not run:** `host/windows/` (UacaHost.cs, bootstrap.js, uaca-chakra.cmd, README.md with the steps to check it on Windows). Only a simulation in a bare V8 context was run.
- Body tests with fake plugins (prefix, gates, write without `--memory`, undeclared leases, switching off at start and mid-session, taint and the net refusal, the note, the quiet-read backstop, host mismatch, catalog problems), `host/path.js` against Node's path, the ES2017 checker, and the simulated Chakra bootstrap. `node test/run.js` runs the body's tests, then each plugin's.
- `scripts/measure.js` reports the body and each plugin; new body budget 192 KB.

### Changed
- **Tool names**: `Urtzi_Aide_*` → `urtzi_*` (the document plugin's prefix). `Urtzi_Aide_info` is split: `urtzi_formats` (formats, engine) and `uaca_info` (version, plugins, rules, session). The `urtzi://` address scheme and `urtzi.*` schemas are unchanged.
- Document parts: `document` → `read`, `info` → `formats`. A bare part name of the default plugin still works (`--plugins sheet`).
- `uaca-cli` commands for documents (`render`, `search`, `verify`, …) are the document plugin's, reached through `uaca-cli` as before.
- Tests: the 26 tests of 0.0.2 are now 22 in `plugins/document/test/run.js` (renamed tools only) and 4 in the body (argument checking, client requests, the web address guard, Node built-ins only).

## 0.0.2 — 2026-12-03

Goal: **a number the AI found in a workbook can be checked by a person in the original.** The address spec was drawn from that case ([docs/ADDRESS.md](docs/ADDRESS.md)).

### Added
- Addresses, version 2: `urtzi://<document>@<version>/<cell|lines|text>/<place>~<check>`. The document is the path under the root; the version is the reader's content hash (saving a workbook again keeps it; moving a sheet keeps it; inserting a row changes it).
- `Urtzi_Aide_sheet`: `cite` gives one address per cell (value, labels, unit); empty and merged cells are refused with the cell to cite instead. `coverage` reports what was read, what the workbook has, which sheets were not read, and what was skipped (schema `urtzi.sheet/2`).
- `Urtzi_Aide_resolve`: takes the document from the address (no `path` needed), and `evidence: [{address, role}]` checks every address an answer rests on at once (`urtzi.review/1`: confirmed or recheck, one summary line per address).
- Plain text files get `lines` places: lines by the file's own line breaks, plus offsets for highlighting. Results show `2줄` and the line with the one before and after.
- `node bin/uaca-cli.js verify <address…> [--role …] [--text]` for the person: checks addresses in the original files and prints them in Korean; exit 1 when a recheck is needed.
- Tests: 25 (the four-cell answer; save again, move a sheet, insert a row, rename a sheet; merged and empty cells; coverage; copied-wrong addresses; root and rules through addresses; lines and line endings; candidates; 0.9.4 addresses; escaping; memory on cells; the person's verify).

### Changed
- **No silent reuse after a change.** `relocated`, `same-text`, `ambiguous` and `unverified` are gone (`urtzi.resolve/2`). A changed document gives `changed` (review: recheck). For text, the new place is offered only as a **candidate**, with its context, for the person to confirm; for cells, what the cell shows now is given, marked as possibly another item. Statuses are now `exact`, `changed`, `missing`, `mismatch`.
- Every address the tools make (outline, query, report, search, web) is version 2. Results' `source` gains `doc` and `version`.
- `Urtzi_Aide_memory_check` reports `review` and candidates; a note whose evidence changed is in `needsReview`. To move a note to new evidence, the person proposes it again with the confirmed address and forgets the old one (a relink event needs the Urtzi app's memory reader first).

### Kept
- Addresses from Urtzi MCP 0.9.4 are still read, under the new rule.

## 0.0.1 — 2026-12-02

First UACA release, restructured from Urtzi MCP 0.9.4. Tool arguments and outputs are unchanged unless listed here.

### Structure
- Split the server into layers: `kernel/` (MCP over stdio, registry, argument checking), `policy/` (root guard, rules, taint, provenance), `plugins/` (one file per plugin), `core/` (sources, layout, addresses), `lib/` (search, web, memory, plan, snapshot, svg).
- `cli/urtzi.js` split into the `core/` library and the person's command line `bin/uaca-cli.js`.
- `engine/` is kept byte-for-byte as in Urtzi 0.9.4.

### Added
- `--plugins` chooses which plugins are on; the agent sees only their tools. `document` and `info` are always on; `memory` and `plan` need `--memory`.
- Tool arguments are checked against each tool's `inputSchema` (types, enums, ranges, required, unknown fields) before the tool runs. Optional arguments given as `null` count as not given.
- The kernel can send requests to the client and match the answers (groundwork for sampling and elicitation; no tool uses it yet).
- `Urtzi_Aide_info` reports `uaca` (version) and `plugins`.
- `test/run.js` (15 tests, no packages) and `scripts/measure.js` (size and start-up budgets).

### Fixed
- Web reading: IPv4 addresses hidden in IPv6 were not recognised as private. `http://[::ffff:127.0.0.1]/` (which URL parsing turns into `::ffff:7f00:1`), IPv4-compatible, NAT64 (`64:ff9b::/96`, `64:ff9b:1::/48`) and 6to4 (`2002::/16`) addresses are now checked as IPv4; Teredo, discard and documentation ranges and unparsable addresses are refused. Documentation IPv4 ranges were added.

### Changed
- **Tool names** now start with `Urtzi_Aide_` instead of `urtzi_` (for example `Urtzi_Aide_render`, `Urtzi_Aide_memory_propose`). The `urtzi://` address scheme and the `urtzi.*/1` schemas are unchanged.
- Server name `uaca`, title "Urtzi Aide Context Adapter", version 0.0.1. The `cli` field in outputs now holds the UACA version.
- Width errors now read "width must be >= 1" / "<= 20000" (from argument checking).
- Web user agent: `UACA/0.0.1 (Urtzi static reader; no scripts)`. `UACA_TEST_ALLOW_PRIVATE` is accepted next to `URTZI_TEST_ALLOW_PRIVATE` (tests only).
- tools/list shows only MCP fields.

### Verified
- Against Urtzi MCP 0.9.4, 65 identical MCP requests (all tools, rules, taint, memory and plan) gave the same results apart from the changes above (compared before the tool rename); command-line outputs for render, outline, report, query, svg, search, rules, memory, plan and snapshots matched.
