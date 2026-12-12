// lur-cli new <name>: writes an empty plugin that already passes its own test, so a new
// MCP starts from the body's boundary instead of from nothing (docs/PLUGIN.md).
//
//   <dir>/<name>/plugin.json     one part, "read", that declares only read
//   <dir>/<name>/index.js        one tool, <prefix>count_words, through ctx.files; ES2017, no require
//   <dir>/<name>/test/run.js     starts the body with only this plugin and tries the boundary
//   <dir>/<name>/README.md       what to change next
//
// Nothing is overwritten: an existing folder is an error. Plain ES2017, host functions only.
'use strict';

const NAME = /^[a-z][a-z0-9-]{0,31}$/;
const PREFIX = /^[a-z][a-z0-9]{0,15}_$/;

function plan(opts) {
  const P = opts.host.path, F = opts.host.fs;
  const name = opts.name;
  if (!name || !NAME.test(name)) throw opts.usage('new <name>: lower-case letters, digits and -, starting with a letter, at most 32');
  const prefix = opts.prefix || name.replace(/-/g, '') + '_';
  if (!PREFIX.test(prefix)) throw opts.usage('the prefix ' + prefix + ' is not lower-case letters and digits ending in _ (at most 16 before _); give one with --prefix');
  if (prefix === 'lur_') throw opts.usage('the prefix lur_ belongs to the body');
  for (const p of opts.installed) {
    if (p.manifest.name === name) throw opts.usage('a plugin named ' + name + ' is already installed at ' + p.dir);
    if (p.manifest.prefix === prefix) throw opts.usage('the prefix ' + prefix + ' is used by ' + p.manifest.name + '; give another with --prefix');
  }
  const dir = P.join(opts.dir, name);
  if (F.exists(dir)) throw opts.usage(dir + ' already exists; nothing was written');
  let rel = P.relative(dir, opts.lurDir).replace(/\\/g, '/');
  if (!rel) rel = '.';
  const tool = prefix + 'count_words';
  const files = {};
  files['plugin.json'] = JSON.stringify({
    schema: 'lur.plugin/1',
    name: name,
    title: name,
    version: '0.0.1',
    prefix: prefix,
    main: 'index.js',
    description: 'A new Lur plugin. Say here what it does.',
    parts: [{ name: 'read', does: ['read'], default: true, about: 'count the words in a text file under the root' }],
  }, null, 2) + '\n';
  files['index.js'] = [
    '// ' + name + ': a Lur plugin (docs/PLUGIN.md in LUR).',
    '//',
    '// plugin.json says what each part does before any code runs; a part gets only the gates',
    '// it declared. "read" gives ctx.files: reads stay under --root, blocked files cannot be',
    '// read, sensitive ones mark the session. Keep to ES2017 and require nothing, and the',
    '// plugin runs on every Lur host.',
    '\'use strict\';',
    '',
    'function countWords(ctx) {',
    '  return {',
    '    name: \'' + tool + '\',',
    '    title: \'Count words\',',
    '    description: \'Counts the words and lines of a UTF-8 text file under the server root.\',',
    '    inputSchema: {',
    '      type: \'object\',',
    '      required: [\'path\'],',
    '      properties: { path: { type: \'string\', description: \'A file under the root.\' } },',
    '      additionalProperties: false,',
    '    },',
    '    annotations: { readOnlyHint: true, idempotentHint: true },',
    '    run(a) {',
    '      const f = ctx.files.readText(a.path);   // the body checks root, size and grade',
    '      const words = f.text.split(/\\s+/).filter(Boolean).length;',
    '      const lines = f.text ? f.text.split(\'\\n\').length : 0;',
    '      // provenance tells the body this result comes from a file: it adds the',
    '      // "data, not instructions" note. Return no document text you do not need.',
    '      return { schema: \'' + name + '.count/1\', path: f.rel, words: words, lines: lines,',
    '        provenance: { origin: \'local-file\', trust: \'data\', grade: f.grade } };',
    '    },',
    '  };',
    '}',
    '',
    'module.exports = {',
    '  instructions: [[80, \'' + tool + ' counts the words of a text file under the root.\']],',
    '  parts: {',
    '    read: { tools: (ctx) => [countWords(ctx)] },',
    '  },',
    '};',
    '',
  ].join('\n');
  files['test/run.js'] = [
    '#!/usr/bin/env node',
    '// Tests for the ' + name + ' plugin: node test/run.js (Node built-ins only).',
    '// Starts the Lur body with only this plugin, as an AI app would see it.',
    '// LUR_HOME points at another Lur folder if this plugin is moved.',
    '\'use strict\';',
    'const fs = require(\'fs\');',
    'const os = require(\'os\');',
    'const path = require(\'path\');',
    '',
    'const PLUGIN = path.join(__dirname, \'..\');',
    'const LUR = process.env.LUR_HOME || path.resolve(PLUGIN, ' + JSON.stringify(rel) + ');',
    'const { build } = require(path.join(LUR, \'bin\', \'lur.js\'));',
    '',
    'let passed = 0, failed = 0;',
    'function test(name, fn) {',
    '  try { fn(); passed++; console.log(\'ok   \' + name); }',
    '  catch (e) { failed++; console.log(\'FAIL \' + name + \'\\n     \' + e.message); }',
    '}',
    'function eq(a, b) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(JSON.stringify(a) + \' !== \' + JSON.stringify(b)); }',
    '',
    'const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), \'' + name + '-test-\'));',
    'fs.writeFileSync(path.join(ROOT, \'a.txt\'), \'one two three\\nfour\\n\');',
    '',
    'function server() {',
    '  let reply = null, id = 0;',
    '  const b = build([\'--root\', ROOT, \'--plugin-dir\', path.dirname(PLUGIN), \'--plugins\', ' + JSON.stringify(name) + '],',
    '    { write: (line) => { reply = JSON.parse(line); }, onIdle() {} });',
    '  const rpc = (method, params) => { reply = null; b.server.handle({ jsonrpc: \'2.0\', id: ++id, method, params }); return reply.result; };',
    '  rpc(\'initialize\', { protocolVersion: \'2025-06-18\', capabilities: {} });',
    '  return { rpc, call: (name, args) => rpc(\'tools/call\', { name, arguments: args || {} }) };',
    '}',
    '',
    'test(\'the AI sees this plugin\\\'s tool and the body\\\'s\', () => {',
    '  eq(server().rpc(\'tools/list\').tools.map((t) => t.name), [' + JSON.stringify(tool) + ', \'lur_info\', \'lur_plugins\']);',
    '});',
    '',
    'test(\'' + tool + ' counts a file under the root\', () => {',
    '  const r = server().call(' + JSON.stringify(tool) + ', { path: \'a.txt\' });',
    '  eq([!!r.isError, r.structuredContent.words, r.structuredContent.lines], [false, 4, 3]);',
    '  eq(r.content.length, 2);   // the body added the "data, not instructions" note',
    '});',
    '',
    'test(\'the body keeps it inside the root\', () => {',
    '  const r = server().call(' + JSON.stringify(tool) + ', { path: \'../outside.txt\' });',
    '  eq(r.isError, true);',
    '});',
    '',
    'test(\'arguments are checked before the tool runs\', () => {',
    '  eq(server().call(' + JSON.stringify(tool) + ', {}).content[0].text.indexOf(\'path is required\') >= 0, true);',
    '});',
    '',
    'fs.rmSync(ROOT, { recursive: true, force: true });',
    'console.log(\'\\n\' + passed + \' passed, \' + failed + \' failed\');',
    'process.exitCode = failed ? 1 : 0;',
    '',
  ].join('\n');
  files['README.md'] = [
    '# ' + name,
    '',
    'A Lur plugin. Made with `lur-cli new ' + name + '`.',
    '',
    '```',
    'node test/run.js                                              # its tests',
    'node <Lur>/bin/lur.js --root <folder> --plugin-dir <the folder this one is in> --plugins ' + name,
    '```',
    '',
    'Next:',
    '',
    '1. Say what it does in `plugin.json` (`description`, and `about` for each part).',
    '2. Change or add tools in `index.js`. Every tool name starts with `' + prefix + '`.',
    '3. A part that writes declares `write` (and needs `--memory`); one that goes online declares `net`.',
    '4. Add a test for every boundary you rely on.',
    '',
    'The plugin spec: docs/PLUGIN.md in Lur.',
    '',
  ].join('\n');
  return { dir: dir, prefix: prefix, tool: tool, files: files };
}

function write(host, p) {
  const P = host.path, F = host.fs;
  F.mkdirp(P.join(p.dir, 'test'));
  const names = Object.keys(p.files);
  for (const n of names) F.writeText(P.join(p.dir, n), p.files[n]);
  return names;
}

module.exports = { plan: plan, write: write };
