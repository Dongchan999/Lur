# Contributing to Lur

Thank you for taking Lur somewhere new. Forks and upgrades are the point of the license; this file is for changes that come back here.

## Sign-off (DCO)

Lur uses the [Developer Certificate of Origin 1.1](https://developercertificate.org/). By signing off a commit you certify that you wrote it, or otherwise have the right to submit it under the project's license (Apache 2.0). Sign every commit:

```
git commit -s -m "Short summary"
```

This adds a line such as `Signed-off-by: Your Name <you@example.com>`. Use your real name or a name you are publicly known by, and an email you can be reached at. Commits without a sign-off cannot be merged. There is no separate CLA.

## Rules of the code

1. **Node built-ins only.** No packages, at run time or in tests. `node test/run.js` checks every `require`.
2. **Stay within the budgets.** `node scripts/measure.js` must pass. If a change needs more room, raise the budget in the same commit and say why.
3. **Keep `plugins/document/engine/` unchanged.** It mirrors the Urtzi app's engine and readers so both stay in step. Change it in Urtzi first, then copy it over.
4. **Plain JavaScript a host engine can run.** The body (`bin/`, `boot/`, `kernel/`, `policy/`, `host/`) and plugins without `hosts` use ES2017 syntax and no host globals; `node scripts/es2017.js` checks it. The body never requires a plugin.
5. **Choices are for the person, simplicity is for the AI.** A new capability is a plugin the person switches on, off unless it is safe and read-only. Deciding actions (accept, confirm, grant) are never tools.
6. **Results stay honest.** Document text keeps its provenance; what could not be read is reported.
7. **Tests with the change.** A boundary (paths, rules, network, plugin capabilities) gets a test that tries to cross it. Plugins keep their own `test/run.js`; the body's `test/run.js` runs them all.
8. **Plugins declare first.** See [docs/PLUGIN.md](docs/PLUGIN.md).

## Before a pull request

```
node test/run.js
node scripts/measure.js
node scripts/es2017.js
```

Describe what changed and why, and note anything that changes outputs (schemas, addresses, tool names).
