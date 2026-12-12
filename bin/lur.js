#!/usr/bin/env node
// Lur: an MCP server with no packages. Node.js 18+.
//
//   node bin/lur.js [--root <folder>] [--memory <folder>] [--rules <rules.json>]
//                    [--plugins document,sheet,folder,…] [--plugin-dir <folder>] [--max-bytes 2000000]
//                    [plugin options, e.g. --font <file> for the document plugin]
//
// --root        the folder plugins may read (default: current folder); nothing outside it
// --memory      the one folder plugins may write in (proposals only); without it nothing is written
// --rules       the person's rules (default <memory>/rules.json): grades, leases, switched-off plugins
// --plugins     which plugins or parts are on (default: document); the agent sees only their tools
// --plugin-dir  another folder of plugins (each with a plugin.json)
//
// Layers: host/node.js (Node modules) → kernel/ (MCP) → policy/ (root, rules, taint, net,
// provenance) → plugins/ (tools, each part with only the gates it declared). docs/ARCHITECTURE.md
'use strict';
const host = require('../host/node.js');
const boot = require('../boot/server.js');
const V = require('../boot/version.js');

function build(args, io) { return boot.build(args, io, host); }

module.exports = { build };

if (require.main === module) {
  let built;
  try { built = build(process.argv.slice(2)); } catch (e) {
    process.stderr.write('lur: ' + e.message + '\n');
    process.exit(2);
  }
  const o = built.options;
  for (const p of built.catalog.problems) process.stderr.write('lur: not loaded: ' + p + '\n');
  host.stdio(built.server, 'lur ' + V.VERSION + ' ready, root ' + o.root + (o.memory ? ', memory ' + o.memory : '') + ', plugins ' + built.plugins.join(','));
}
