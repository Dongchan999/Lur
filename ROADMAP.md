# Roadmap to 1.0

Lur goes slowly to 1.0 and builds only the basic frame first. Every release keeps: Node built-ins only, size and start-up within budget, tests for every boundary.

| Version | Focus |
|---|---|
| **0.0.1** | Restructure into kernel, policy, plugins, core; plugin choice; argument checking; IPv6 guard fix; tests and budgets. *(done)* |
| **0.0.2** | **A person can check a number the AI found in a workbook.** Address spec drawn from that case: document, version, place; several addresses per answer; no silent reuse after a change; coverage. *(done)* |
| **0.0.3** | **Safe MCP frame and plugins.** Body (kernel, policy, boot, host) apart from the document plugin; plugin spec with declared capabilities; the person switches plugins off; example plugin; Windows Chakra host written (not yet run). *(done)* |
| **0.0.4** | **Ground for anyone's MCP.** `lur-cli new` makes a plugin that passes its own test; a core edition without the document plugin; the plugin spec in English. *(done)* |
| **0.0.5** | **Renamed Lur.** UACA becomes Lur (earth): commands, body tools, environment variables, file names; logo and mascot. *(done)* |
| **0.0.6** | **The first chimera.** Hearts from retired, once-standard MIT projects joined in one plugin: Lunr (full-text) and Atom's fuzzaldrin (names) in `chimera_find`; their original tests run on the copies; ORIGINS.md ledger; candidate list in docs/CHIMERA.md. *(done)* |
| 0.0.7 | **Run the Chakra host on Windows** (host/windows/README.md) and fix what it shows. **Security.** Pin the checked IP for web fetches (no DNS rebinding gap); search without blocking the server. **Text extraction as a spec**, so the layout engine can change without making text addresses `mismatch`. |
| 0.1.x | **Policy as a layer.** Profiles (`reader`, `offline`, …) on top of `--plugins`; safest defaults; the four principles checked in results ("not seen" fields up front). |
| 0.2.x | **Plugin spec settled.** Two or three more examples; a way to check a plugin's code against its declaration on Node. |
| 0.3.x | **Memory in two layers.** Style (long-lived, no facts) and facts (live with evidence, expire when it changes). |
| 0.4.x | **Readers.** DOCX; a minimal PDF text reader. |
| 0.5.x | **No install.** Runtime strategy: the OS's own engine where there is one, a small embedded engine elsewhere. Hard limit 50 MB for one file. |
| 0.6–0.9 | **Conductor mode** (Lur asks the model through sampling and checks the answer); local embeddings; docs in English; outside review. |
| 1.0 | Plugin API and `urtzi://` spec frozen; first public release (the repository stays private until then). |

Decided:
- One address is one place; one answer may carry several addresses with roles (0.0.2).
- A changed document is never relinked silently; text candidates are shown for a person to confirm. Automatic relinking only if real use asks for it (0.0.2).
- Tool names start with the plugin's prefix; the body's are `lur_` (0.0.3). The document plugin's prefix is `urtzi_`; its address scheme stays `urtzi://` and schemas stay `urtzi.*/1`.

Open questions:
- Addresses beyond documents. Proposal: `urtzi://` stays the document plugin's scheme (Urtzi app and 0.9.4 addresses still read). If another plugin needs checkable addresses, a body-level form `lur://<plugin>/<place>~<check>` whose resolving the body hands to that plugin, rather than every plugin inventing a scheme. Not decided.
- Does the Urtzi app read a rules.json that has the new `plugins` field? Unchecked.
- On Node, a plugin can still require `fs` itself; the gates are a promise there. Real only on hosts without `fs` (Chakra).
- Relinking a memory note to new evidence: needs a new event in the Urtzi app's memory reader (`plugins/document/engine/memory-board.js`) first.
- Cell candidates after a change (e.g. the same label in the next row): wait for real use.
- Repository and package name (`lur` on npm is to be checked before publishing; `package.json` is private until then).
