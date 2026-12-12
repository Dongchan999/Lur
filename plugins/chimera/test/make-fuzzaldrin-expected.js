#!/usr/bin/env node
// Writes test/fuzzaldrin-expected.json: the answers of the ORIGINAL fuzzaldrin 2.1.0 (Atom's
// fuzzy matcher) for the paths and queries below. fuzzaldrin's own specs are CoffeeScript
// and are not in its npm package, so the copy in hearts/fuzzaldrin is checked against the
// original's answers instead (test/run.js compares them, every result and every score).
//
//   node make-fuzzaldrin-expected.js <folder of the unpacked npm package fuzzaldrin@2.1.0>
//
// Run on Linux or macOS: the original takes the path separator from the system ("/").
'use strict';
const fs = require('fs');
const path = require('path');

const PATHS = [
  'README.md', 'README.ko.md', 'CHANGELOG.md', 'NOTICE', 'package.json', 'bin/lur.js', 'bin/lur-cli.js',
  'boot/server.js', 'boot/catalog.js', 'boot/scaffold.js', 'boot/version.js', 'kernel/rpc.js', 'kernel/registry.js',
  'kernel/validate.js', 'kernel/errors.js', 'policy/index.js', 'policy/rules.js', 'policy/net.js', 'host/node.js',
  'host/path.js', 'host/windows/bootstrap.js', 'host/windows/LurHost.cs', 'docs/PLUGIN.md', 'docs/PLUGIN.ko.md',
  'docs/ARCHITECTURE.md', 'plugins/folder/index.js', 'plugins/folder/plugin.json', 'plugins/chimera/index.js',
  'plugins/document/core/layout.js', 'plugins/document/core/source.js', 'src/components/SearchBox.jsx',
  'src/components/search-results.tsx', 'src/utils/string_utils.py', 'test/fixtures/report 2024.xlsx',
  'Documents/회의록/2026-12-01 주간회의.md', 'Documents/회의록/2026-12-08 주간회의.md', 'Documents/계약서_최종.hwpx',
  'a/b/c/d/e/f/g/deep-file.txt', 'Makefile', 'makefile.old', 'MAKE/file', 'x', 'xx/x', 'node_modules_backup/lib/index.js',
  'app/models/user.rb', 'app/models/user_profile.rb', 'app/controllers/users_controller.rb', 'spec/models/user_spec.rb',
  'Gruntfile.js', 'gulpfile.js', '.eslintrc.json', 'config/settings.yml', 'config/settings.local.yml',
];
const QUERIES = [
  'readme', 'README', 'rdme', 'chlog', 'pkg', 'lur', 'lurcli', 'lur-cli', 'srv', 'server', 'boot/srv', 'kernel/rpc',
  'rpc', 'validate', 'vld', 'policy', 'pol/net', 'host', 'boot', 'winboot', 'LurHost', 'lh', 'plugin', 'PLUGIN',
  'plugin.ko', 'folder', 'chimera', 'layout', 'SearchBox', 'sb', 'search results', 'str_ut', 'report', '2024',
  '회의록', '주간', '계약', 'deep', 'dfile', 'make', 'Make', 'mkfl', 'x', 'user', 'usr', 'user_spec', 'users',
  'grunt', 'eslint', 'settings', 'set loc', 'zzz', 'models/user', 'app user',
];

function main() {
  const dir = process.argv[2];
  if (!dir) { process.stderr.write('usage: node make-fuzzaldrin-expected.js <unpacked fuzzaldrin@2.1.0>\n'); process.exit(2); }
  const original = require(path.resolve(dir, 'lib', 'fuzzaldrin.js'));
  const out = { made_with: 'fuzzaldrin@2.1.0 (npm), ' + process.platform + ', node ' + process.version, paths: PATHS, queries: [] };
  for (const q of QUERIES) {
    const objs = PATHS.map((p) => ({ rel: p }));
    out.queries.push({
      query: q,
      filter: original.filter(PATHS, q),
      filterKeyMax5: original.filter(objs, q, { key: 'rel', maxResults: 5 }).map((o) => o.rel),
      scores: PATHS.map((p) => original.score(p, q)),
      matches: PATHS.map((p) => original.match(p, q)),
    });
  }
  fs.writeFileSync(path.join(__dirname, 'fuzzaldrin-expected.json'), JSON.stringify(out) + '\n');
  process.stdout.write('wrote ' + out.queries.length + ' queries x ' + PATHS.length + ' paths\n');
}
main();
