#!/usr/bin/env node
// The chimera plugin's tests: node plugins/chimera/test/run.js (node test/run.js runs it too).
//   1. Lunr 2.3.9's own tests, unchanged, against hearts/lunr.js (test/lunr-runner.js)
//   2. hearts/fuzzaldrin against the original fuzzaldrin 2.1.0's answers (fuzzaldrin-expected.json)
//   3. chimera_find through the body, as an AI app would call it, inside the read gate
// No packages; fixtures go in a temporary folder.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const HERE = path.join(__dirname, '..', '..', '..');   // the Lur folder
let passed = 0, failed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function eq(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((msg || 'not equal') + ': ' + x + ' !== ' + y); }
function ok(v, msg) { if (!v) throw new Error(msg || 'expected true'); }

// ---------------------------------------------------------------- fixtures
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lur-chimera-'));
const ROOT = path.join(TMP, 'root'), MEM = path.join(TMP, 'mem');
function put(rel, text) { const p = path.join(ROOT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
put('bin/lur-cli.js', '// the command line\nfunction main() { return plugins(); }\n');
put('docs/guide.md', '# Guide\n\nEvery plugin declares its capabilities first.\nThe body hands it only those.\n');
put('notes/회의록.md', '회의 결정\n문서를 다음 주까지 정리합니다.\n예산은 그대로.\n');
put('notes/shopping.txt', 'apples\nbread\n');
put('src/server.js', 'function feed(line) {\n  return handle(JSON.parse(line));\n}\n');
put('sub/secret.txt', 'the launch codename is heron\n');
put('sub/blocked.txt', 'blocked words about heron\n');
put('pic.png', '\u0000\u0001binary');
put('big.log', 'heron '.repeat(220000));   // over the 1 MB a file may have for the text index
fs.mkdirSync(MEM);
fs.writeFileSync(path.join(MEM, 'rules.json'), JSON.stringify({ schema: 'urtzi.rules/1', root: ROOT, default: 'normal',
  grades: [{ path: 'sub/secret.txt', grade: 'sensitive' }, { path: 'sub/blocked.txt', grade: 'blocked' }], leases: [] }));

const { build } = require(path.join(HERE, 'bin', 'lur.js'));
function server(extra) {
  const out = [];
  const b = build(['--root', ROOT, '--plugins', 'chimera', '--max-bytes', String(4 * 1024 * 1024)].concat(extra || []),
    { write: (line) => out.push(JSON.parse(line)), onIdle() {} });
  let id = 0;
  const s = {
    rpc(method, params) { out.length = 0; b.server.handle({ jsonrpc: '2.0', id: ++id, method, params }); return out[0]; },
    call(args) { const r = s.rpc('tools/call', { name: 'chimera_find', arguments: args }).result; return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); },
  };
  s.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
  return s;
}
const paths = (r) => r.files.map((f) => f.path);

// ---------------------------------------------------------------- the hearts, as they were
test('heart 1: Lunr 2.3.9\'s own tests pass on hearts/lunr.js', async () => {
  const r = await require('./lunr-runner.js').run();
  ok(r.files >= 18, 'found ' + r.files + ' test files');
  ok(r.passed >= 480, 'only ' + r.passed + ' passed');
  eq(r.failures, []);
});

test('heart 2: hearts/fuzzaldrin gives the original fuzzaldrin 2.1.0\'s answers', () => {
  const e = require('./fuzzaldrin-expected.json');
  const f = require('../hearts/fuzzaldrin/index.js');
  let n = 0;
  for (const q of e.queries) {
    eq(f.filter(e.paths, q.query), q.filter, 'filter ' + q.query);
    eq(f.filter(e.paths.map((p) => ({ rel: p })), q.query, { key: 'rel', maxResults: 5 }).map((o) => o.rel), q.filterKeyMax5, 'filter key ' + q.query);
    e.paths.forEach((p, i) => { eq(f.score(p, q.query), q.scores[i], 'score ' + p + ' ' + q.query); eq(f.match(p, q.query), q.matches[i], 'match ' + p + ' ' + q.query); n += 2; });
  }
  ok(n > 5000, 'compared ' + n);
});

// ---------------------------------------------------------------- the chimera, through the body
test('declares only read; the body sets the annotations', () => {
  const s = server();
  const t = s.rpc('tools/list').result.tools.find((x) => x.name === 'chimera_find');
  eq(t.annotations.readOnlyHint, true); eq(t.annotations.openWorldHint, false);
  const p = JSON.parse(s.rpc('tools/call', { name: 'lur_plugins', arguments: {} }).result.content[0].text).installed.find((x) => x.name === 'chimera');
  eq(p.parts.map((x) => [x.name, x.does]), [['find', ['read']]]);
});

// ---------------------------------------------------------------- where the code came from
const CH = path.join(__dirname, '..');
function walk(dir) { let out = []; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); out = e.isDirectory() ? out.concat(walk(p)) : out.concat([p]); } return out; }

test('origins: plugin.json names both hearts with license and source, and lur_plugins shows them', () => {
  const p = JSON.parse(server().rpc('tools/call', { name: 'lur_plugins', arguments: {} }).result.content[0].text).installed.find((x) => x.name === 'chimera');
  eq(p.origins.map((o) => [o.name, o.version, o.license]), [['Lunr', '2.3.9', 'MIT'], ['fuzzaldrin (Atom)', '2.1.0', 'MIT']]);
  for (const o of p.origins) { ok(/^https:\/\/registry\.npmjs\.org\/.+ \(sha512-/.test(o.source), o.source); ok(/Copyright/.test(o.copyright), o.copyright); }
  eq(server().call({ query: 'lurcli' }).hearts.map((h) => /MIT/.test(h)), [true, true]);
});

test('ledger: every ported file is in ORIGINS.md with its checksum as shipped', () => {
  const ledger = fs.readFileSync(path.join(HERE, 'ORIGINS.md'), 'utf8');
  const sums = {};
  ledger.replace(/^\| `plugins\/chimera\/([^`]+)` \| `[^`]+` \| `([0-9a-f]{64})` \| `([0-9a-f]{64})` \|/gm, (_, f, up, lur) => { sums[f] = lur; });
  const files = [].concat(walk(path.join(CH, 'hearts')), walk(path.join(CH, 'licenses')), walk(path.join(CH, 'test', 'lunr')))
    .map((p) => path.relative(CH, p).split(path.sep).join('/')).filter((f) => f !== 'test/lunr/SOURCE.md');
  ok(files.length >= 26, 'files ' + files.length);
  for (const f of files) {
    ok(sums[f], f + ' is not in ORIGINS.md');
    eq(require('crypto').createHash('sha256').update(fs.readFileSync(path.join(CH, f))).digest('hex'), sums[f], 'SHA-256 of ' + f);
  }
  eq(Object.keys(sums).length, files.length, 'ORIGINS.md lists a file that is not there');
});

test('heads: each heart names its source, its license and where the license text is', () => {
  for (const f of walk(path.join(CH, 'hearts'))) {
    const head = fs.readFileSync(f, 'utf8').split('\n').slice(0, 12).join('\n');
    ok(/Source: https:\/\/registry\.npmjs\.org\//.test(head) && /sha512-/.test(head) && /MIT/.test(head) && /Copyright/.test(head), f);
    const lic = /lunr/.test(f) ? 'lunr.LICENSE' : 'fuzzaldrin.LICENSE.md';
    ok(fs.existsSync(path.join(CH, 'licenses', lic)), lic);
  }
  ok(/Permission is hereby granted/.test(fs.readFileSync(path.join(CH, 'licenses', 'lunr.LICENSE'), 'utf8')));
  ok(/Permission is hereby granted/.test(fs.readFileSync(path.join(CH, 'licenses', 'fuzzaldrin.LICENSE.md'), 'utf8')));
});

test('names: Atom\'s fuzzy matcher finds bin/lur-cli.js from "lurcli"', () => {
  const r = server().call({ query: 'lurcli' });
  eq(r.files[0].path, 'bin/lur-cli.js');
  ok(r.files[0].name && r.files[0].name.matched_at.length === 6, JSON.stringify(r.files[0]));
});

test('contents: Lunr finds words with their line numbers, forgives one typo, stems English', () => {
  const s = server();
  let r = s.call({ query: 'capability' });
  eq(r.files[0].path, 'docs/guide.md');
  eq(r.files[0].text.lines[0], { line: 3, text: 'Every plugin declares its capabilities first.' });
  r = s.call({ query: 'capabilitis' });   // a typo
  eq(r.files[0].path, 'docs/guide.md');
  r = s.call({ query: 'declared' });      // stemmed to "declar", like "declares"
  eq(paths(r)[0], 'docs/guide.md');
});

test('Korean: a word finds the same word with a particle ("문서" finds "문서를")', () => {
  const r = server().call({ query: '문서' });
  eq(r.files[0].path, 'notes/회의록.md');
  eq(r.files[0].text.lines[0].line, 2);
  ok(r.files[0].text.words.indexOf('문서를') >= 0, JSON.stringify(r.files[0].text));
});

test('Lunr\'s own query syntax works when written', () => {
  const s = server();
  let r = s.call({ query: '+plugin +body' });
  eq(paths(r).filter((p) => r.files.find((f) => f.path === p).text), ['docs/guide.md']);
  r = s.call({ query: 'name:shopping' });
  eq(r.searched.text_mode, 'lunr query syntax');
  eq(paths(r)[0], 'notes/shopping.txt');
});

test('both hearts in one ranking: a name match and a content match together rank first', () => {
  const r = server().call({ query: 'server feed' });
  eq(r.files[0].path, 'src/server.js');
  ok(r.files[0].name && r.files[0].text, JSON.stringify(r.files[0]));
});

test('under, limit and names_only', () => {
  const s = server();
  let r = s.call({ query: 'e', under: 'notes', limit: 1 });
  eq(r.shown, 1); ok(r.files[0].path.indexOf('notes/') === 0);
  r = s.call({ query: 'guide', names_only: true });
  eq(r.searched.texts, 0); eq(r.files[0].path, 'docs/guide.md'); ok(!r.files[0].text);
  r = s.call({ query: 'heron', under: '../' });
  eq(r.files, []);
});

test('the read gate: blocked files are never read or named; a named sensitive file marks the session', () => {
  const s = server(['--rules', path.join(MEM, 'rules.json')]);
  let r = s.call({ query: 'blocked words' });
  ok(paths(r).indexOf('sub/blocked.txt') < 0, 'blocked file named');
  eq(r.searched.blocked, 1);
  eq(r.session.taint, []);
  r = s.call({ query: 'heron' });
  ok(paths(r).indexOf('sub/secret.txt') >= 0);
  ok(paths(r).indexOf('sub/blocked.txt') < 0);
  eq(r.files.find((f) => f.path === 'sub/secret.txt').grade, 'sensitive');
  eq(r.session.taint, ['sensitive']);
});

test('binary and large files are not read; the result says how many were skipped', () => {
  const r = server().call({ query: 'heron' });
  ok(paths(r).indexOf('big.log') < 0 || !r.files.find((f) => f.path === 'big.log').text, 'big.log was read');
  ok(r.searched.skipped.large >= 1 && r.searched.skipped.notText >= 1, JSON.stringify(r.searched.skipped));
  eq(r.provenance, { origin: 'local-file', trust: 'data' });
});

test('the index is rebuilt when a file changes', () => {
  const s = server();
  eq(s.call({ query: 'pomegranate' }).files, []);
  put('notes/shopping.txt', 'apples\nbread\npomegranate\n');
  eq(paths(s.call({ query: 'pomegranate' })), ['notes/shopping.txt']);
});

test('plain ES2017: index.js and the hearts pass the body\'s check', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(HERE, 'scripts', 'es2017.js'),
    path.join(__dirname, '..', 'index.js'), path.join(__dirname, '..', 'hearts')], { encoding: 'utf8' });
  eq(r.status, 0, r.stdout + r.stderr);
});

// ---------------------------------------------------------------- run
(async () => {
  for (const t of tests) {
    try { await t.fn(); passed++; process.stdout.write('ok   ' + t.name + '\n'); }
    catch (e) { failed++; process.stdout.write('FAIL ' + t.name + '\n     ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n     ') + '\n'); }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  process.stdout.write('\n' + passed + ' passed, ' + failed + ' failed\n');
  process.exitCode = failed ? 1 : 0;
})();
