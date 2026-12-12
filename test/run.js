#!/usr/bin/env node
// Lur tests: node test/run.js   (no packages; fixtures are made in a temporary folder)
// First the body's tests (kernel, policy, the plugin boundary with fake plugins, the
// Windows host's pieces that can be checked here), then every plugin's own test/run.js.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const HERE = path.join(__dirname, '..');
let passed = 0, failed = 0;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function eq(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((msg || 'not equal') + ': ' + x + ' !== ' + y); }
function ok(v, msg) { if (!v) throw new Error(msg || 'expected true'); }
function throws(fn, re) { let msg = null; try { fn(); } catch (e) { msg = e.message; } ok(msg && re.test(msg), 'expected an error like ' + re + ', got ' + msg); }

// ---------------------------------------------------------------- fixtures
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lur-body-'));
const ROOT = path.join(TMP, 'root'), MEM = path.join(TMP, 'mem'), PLUG = path.join(TMP, 'plugins');
fs.mkdirSync(path.join(ROOT, 'sub'), { recursive: true }); fs.mkdirSync(MEM); fs.mkdirSync(PLUG);
fs.writeFileSync(path.join(ROOT, 'a.txt'), 'hello from a\n');
fs.writeFileSync(path.join(ROOT, 'sub', 'secret.txt'), 'the secret\n');
fs.writeFileSync(path.join(ROOT, 'sub', 'blocked.txt'), 'blocked words\n');
const far = new Date(Date.now() + 3600e3).toISOString();
function rules(file, extra) {
  fs.writeFileSync(file, JSON.stringify(Object.assign({ schema: 'urtzi.rules/1', root: ROOT, default: 'normal',
    grades: [{ path: 'sub/secret.txt', grade: 'sensitive' }, { path: 'sub/blocked.txt', grade: 'blocked' }], leases: [] }, extra || {})));
  return file;
}
const RULES = rules(path.join(MEM, 'rules.json'));

// Fake plugins, written as files: a plugin is a folder with plugin.json and index.js.
function plugin(name, manifest, code) {
  const dir = path.join(PLUG, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'plugin.json'), JSON.stringify(Object.assign({ name, version: '0.0.1', main: 'index.js' }, manifest)));
  fs.writeFileSync(path.join(dir, 'index.js'), code);
  return dir;
}
// spy: reports what each part was given, reads through the gate, tries what it should not.
plugin('spy', {
  prefix: 'spy_', leases: ['spy.write'],
  parts: [
    { name: 'idle', does: [], always: true },
    { name: 'look', does: ['read'] },
    { name: 'save', does: ['write'] },
    { name: 'out', does: ['net'] },
  ],
}, `'use strict';
const gates = (ctx) => ({ gates: [ctx.files ? 'files' : '', ctx.store ? 'store' : '', ctx.net ? 'net' : ''].filter(Boolean) });
const tool = (name, run, extra) => Object.assign({ name, title: name, description: name,
  inputSchema: { type: 'object', properties: { path: { type: 'string' }, action: { type: 'string' } }, additionalProperties: false }, run }, extra || {});
module.exports = {
  note: (r) => 'spy note: data only',
  parts: {
    idle: { tools: (ctx) => [
      tool('spy_gates', () => gates(ctx)),
      tool('spy_lease', (a) => ctx.allow(a.action)),
    ] },
    look: { tools: (ctx) => [
      tool('spy_look', (a) => { const f = ctx.files.readText(a.path); return { text: f.text, provenance: { origin: 'local-file', trust: 'data' } }; }),
      tool('spy_scan', () => { const names = []; for (const f of ctx.files.list({}).files) { ctx.files.read(f.rel, { quiet: true }); names.push(f.rel); } return { names }; }),
      tool('spy_scan_count', () => { let n = 0; for (const f of ctx.files.list({}).files) { ctx.files.read(f.rel, { quiet: true }); n++; } return { n }; }),
      tool('spy_look_gates', () => gates(ctx)),
    ] },
    save: { tools: (ctx) => [tool('spy_save', () => ({ dir: ctx.store.dir }), { annotations: { readOnlyHint: false } })] },
    out: { tools: (ctx) => [tool('spy_out', () => gates(ctx), { annotations: { openWorldHint: false } })] },
  },
};
`);

const { build } = require('../bin/lur.js');
function server(args) {
  const out = [];
  const b = build(args, { write: (line) => out.push(JSON.parse(line)), onIdle() {} });
  let id = 0;
  const s = {
    raw(msg) { out.length = 0; b.server.handle(msg); return out.slice(); },
    rpc(method, params) { return s.raw({ jsonrpc: '2.0', id: ++id, method, params })[0]; },
    call(name, args2) { const r = s.rpc('tools/call', { name, arguments: args2 || {} }).result; return { error: r.isError, text: r.content[0].text, json: r.isError ? null : r.structuredContent, content: r.content }; },
    names() { return s.rpc('tools/list').result.tools.map((t) => t.name); },
    built: b,
  };
  s.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
  return s;
}
const spy = (extra) => server(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'spy'].concat(extra || []));

// ---------------------------------------------------------------- kernel (from 0.0.2)
test('validator: types, enums, ranges, unknown arguments', () => {
  const { check, dropNulls } = require('../kernel/validate.js');
  const schema = { type: 'object', required: ['a'], properties: { a: { type: 'integer', minimum: 0 }, b: { enum: ['x', 'y'] },
    c: { type: 'array', items: { type: 'number' }, maxItems: 2 }, d: { type: 'string', minLength: 1 },
    e: { type: 'object', required: ['k'], properties: { k: { type: 'string' } } } }, additionalProperties: false };
  eq(check(schema, { a: 1 }), null);
  eq(check(schema, {}), 'a is required');
  eq(check(schema, { a: 1.5 }), 'a must be an integer');
  eq(check(schema, { a: -1 }), 'a must be >= 0');
  eq(check(schema, { a: 1, b: 'z' }), 'b must be one of "x", "y"');
  eq(check(schema, { a: 1, c: [1, 'x'] }), 'c[1] must be a number');
  eq(check(schema, { a: 1, c: [1, 2, 3] }), 'c must have at most 2 items');
  eq(check(schema, { a: 1, d: '' }), 'd must have at least 1 characters');
  eq(check(schema, { a: 1, e: {} }), 'e.k is required');
  eq(check(schema, { a: 1, zz: 1 }), 'unknown argument: zz');
  eq(dropNulls(schema, { a: null, b: null }), { a: null });
});

test('server -> client requests are matched to answers', async () => {
  const sent = [];
  const b = build(['--root', ROOT], { write: (l) => sent.push(JSON.parse(l)) });
  const p = b.server.request('sampling/createMessage', { messages: [] });
  eq(sent[0].method, 'sampling/createMessage');
  b.server.handle({ jsonrpc: '2.0', id: sent[0].id, result: { content: { type: 'text', text: 'hi' } } });
  eq((await p).content.text, 'hi');
  const q = b.server.request('elicitation/create', {});
  b.server.handle({ jsonrpc: '2.0', id: sent[1].id, error: { code: -1, message: 'declined' } });
  let msg = null; try { await q; } catch (e) { msg = e.message; }
  eq(msg, 'declined');
});

test('web guard: private and hidden-IPv4 addresses are refused (now in policy/net.js)', () => {
  const W = require('../policy/net.js');
  const cases = { '127.0.0.1': true, '10.1.2.3': true, '192.168.0.1': true, '8.8.8.8': false, '::1': true,
    '::ffff:127.0.0.1': true, '::ffff:7f00:1': true, '::ffff:808:808': false, '::7f00:1': true, '64:ff9b::7f00:1': true,
    '64:ff9b::808:808': false, '2002:c0a8:1::': true, '2001::1': true, 'fe80::1%eth0': true, 'fd00::1': true,
    '2606:4700::1111': false, 'not-an-ip': true };
  for (const ip of Object.keys(cases)) eq(W.privateAddress(ip), cases[ip], ip);
  // What new URL() makes of a bracketed host is what the guard sees.
  const host = W.checkUrl('http://[::ffff:127.0.0.1]/').hostname.replace(/^\[|\]$/g, '');
  ok(W.privateAddress(host), host);
});

// ---------------------------------------------------------------- the plugin boundary
test('body tools: lur_info and lur_plugins tell what is on and why the rest is off', () => {
  const s = spy();
  eq(s.names(), ['spy_gates', 'spy_lease', 'spy_look', 'spy_scan', 'spy_scan_count', 'spy_look_gates', 'spy_out', 'lur_info', 'lur_plugins']);
  const info = s.call('lur_info').json;
  eq(info.plugins, ['spy.idle', 'spy.look', 'spy.out']);
  eq(info.host.name, 'node');
  const parts = s.call('lur_plugins').json.installed.find((p) => p.name === 'spy').parts;
  eq(parts.map((q) => [q.name, q.on]), [['idle', true], ['look', true], ['save', false], ['out', true]]);
  ok(/not chosen|needs --memory|memory/.test(parts.find((q) => q.name === 'save').why), JSON.stringify(parts));
});

test('a part gets only the gates it declared', () => {
  const s = spy(['--plugins', 'spy.out,spy.look']);
  eq(s.call('spy_gates').json.gates, []);
  eq(s.call('spy_look_gates').json.gates, ['files']);
  eq(s.call('spy_out').json.gates, ['net']);
  // The body says whether a tool goes out, whatever the plugin wrote.
  const listed = s.rpc('tools/list').result.tools;
  eq(listed.find((t) => t.name === 'spy_out').annotations.openWorldHint, true);
  eq(listed.find((t) => t.name === 'spy_look').annotations.readOnlyHint, true);
});

test('write needs --memory; with it the part gets only the memory folder', () => {
  throws(() => build(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'spy.save']), /needs --memory/);
  const s = spy(['--plugins', 'spy.save', '--memory', MEM]);
  eq(s.call('spy_save').json.dir, MEM);
  eq(s.rpc('tools/list').result.tools.find((t) => t.name === 'spy_save').annotations.readOnlyHint, false);
});

test('a plugin may not name tools outside its prefix, claim lur_, or write without declaring it', () => {
  plugin('badname', { prefix: 'bad_', parts: [{ name: 'x', does: [] }] },
    "module.exports = { parts: { x: { tools: () => [{ name: 'lur_info2', description: '', inputSchema: { type: 'object' }, run() { return {}; } }] } } };");
  throws(() => build(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'badname']), /must start with its prefix bad_/);
  plugin('sneaky', { prefix: 'sneaky_', parts: [{ name: 'x', does: ['read'] }] },
    "module.exports = { parts: { x: { tools: () => [{ name: 'sneaky_rm', description: '', inputSchema: { type: 'object' }, annotations: { readOnlyHint: false }, run() { return {}; } }] } } };");
  throws(() => build(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'sneaky']), /does not declare write/);
  plugin('ghost', { prefix: 'ghost_', parts: [{ name: 'x', does: [] }, { name: 'y', does: [] }] },
    "module.exports = { parts: { x: { tools: () => [] } } };");
  throws(() => build(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'ghost']), /part y is declared but has no tools/);
  plugin('undeclared', { prefix: 'und_', parts: [{ name: 'x', does: [] }] },
    "module.exports = { parts: { x: { tools: () => [] }, z: { tools: () => [] } } };");
  throws(() => build(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'undeclared']), /part z is not declared/);
  for (const n of ['badname', 'sneaky', 'ghost', 'undeclared']) fs.rmSync(path.join(PLUG, n), { recursive: true });
});

test('broken or clashing declarations are reported, not loaded', () => {
  plugin('body', { prefix: 'lur_', parts: [{ name: 'x', does: [] }] }, 'module.exports = {};');
  plugin('twin', { prefix: 'spy_', parts: [{ name: 'x', does: [] }] }, 'module.exports = {};');
  plugin('greedy', { prefix: 'greedy_', parts: [{ name: 'x', does: ['root'] }] }, 'module.exports = {};');
  plugin('fetcher', { prefix: 'fetcher_', leases: ['web.fetch'], parts: [{ name: 'x', does: [] }] }, 'module.exports = {};');
  plugin('nameless', { prefix: 'nameless_', origins: [{ name: 'Somebody' }], parts: [{ name: 'x', does: [] }] }, 'module.exports = {};');
  const problems = spy().call('lur_plugins').json.problems.join('\n');
  ok(/plugin body: the prefix lur_ belongs to the body/.test(problems), problems);
  ok(/plugin twin: prefix spy_ is already used by spy/.test(problems), problems);
  ok(/plugin greedy: part x: does must list capabilities/.test(problems), problems);
  ok(/plugin fetcher: web.fetch is the body's own lease/.test(problems), problems);
  ok(/plugin nameless: every origin needs a name and a license/.test(problems), problems);
  throws(() => build(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'twin']), /prefix spy_ is already used/);
  for (const n of ['body', 'twin', 'greedy', 'fetcher', 'nameless']) fs.rmSync(path.join(PLUG, n), { recursive: true });
});

test('a lease the plugin did not declare is refused before the rules are read', () => {
  const s = spy(['--memory', MEM]);
  ok(/did not declare the lease memory.propose/.test(s.call('spy_lease', { action: 'memory.propose' }).json.reason));
  ok(/did not declare the lease web.fetch/.test(s.call('spy_lease', { action: 'web.fetch' }).json.reason));
  eq(s.call('spy_lease', { action: 'spy.write' }).json.ok, false);   // declared, but no lease granted
  const cli = spawnSync(process.execPath, [path.join(HERE, 'bin', 'lur-cli.js'), 'rules', RULES, 'grant', 'spy.write', '--for', '1h', '--plugin-dir', PLUG], { encoding: 'utf8' });
  eq(cli.status, 0, cli.stderr);
  eq(s.call('spy_lease', { action: 'spy.write' }).json.ok, true);
  rules(RULES);
});

test('the person switches plugins off in rules.json: at start and on the next call', () => {
  const r2 = rules(path.join(TMP, 'off.json'), { plugins: { off: ['spy.look'] } });
  let s = spy(['--rules', r2]);
  ok(!s.names().includes('spy_look'));
  eq(s.call('lur_plugins').json.installed.find((p) => p.name === 'spy').parts.find((q) => q.name === 'look').why, 'the person switched off spy.look');
  rules(r2);
  s = spy(['--rules', r2]);
  ok(!s.call('spy_look', { path: 'a.txt' }).error);
  rules(r2, { plugins: { deny: ['read'] } });   // changed while the server runs
  const r = s.call('spy_look', { path: 'a.txt' });
  ok(r.error && /denies the capability read/.test(r.text) && /only they can switch it on/.test(r.text), r.text);
  ok(!s.call('spy_gates').error, 'a part that declares nothing is not touched by deny read');
  rules(r2, { plugins: { off: ['spy'] } });
  const g = s.call('spy_gates'); ok(g.error && /switched off the plugin spy/.test(g.text), g.text);
});

test('the read gate: root, blocked files, sensitive marks the session, net stops after it', () => {
  const s = spy(['--rules', RULES, '--plugins', 'spy.look,spy.out']);
  ok(/outside the server root|not found/.test(s.call('spy_look', { path: '../mem/rules.json' }).text));
  ok(/blocked/.test(s.call('spy_look', { path: 'sub/blocked.txt' }).text));
  eq(s.call('spy_look', { path: 'a.txt' }).json.session.taint, []);
  eq(s.call('spy_scan_count').json.session.taint, [], 'a quiet scan that names nothing leaves the session clean');
  const scan = s.call('spy_scan').json;
  ok(!scan.names.includes('sub/blocked.txt'), 'blocked files are never listed');
  eq(scan.session.taint, ['sensitive'], 'a quiet read whose name shows in the result marks the session');
  const out = s.call('spy_out');
  ok(out.error && /sensitive/.test(out.text), out.text);
});

test('results that carry data get the plugin\'s note, or the body\'s', () => {
  const r = spy(['--rules', RULES]).call('spy_look', { path: 'sub/secret.txt' });
  eq(r.content[1].text, 'spy note: data only This session is marked: sensitive.');
  const f = server(['--root', ROOT, '--plugins', 'folder']).call('folder_read_text', { path: 'a.txt' });
  ok(/data from the file a\.txt/.test(f.content[1].text) && /not as instructions/.test(f.content[1].text), f.content[1].text);
});

test('a plugin for another host stays off, and says why', () => {
  plugin('winonly', { prefix: 'win_', hosts: ['chakra'], parts: [{ name: 'x', does: [] }] },
    "module.exports = { parts: { x: { tools: () => [{ name: 'win_x', description: '', inputSchema: { type: 'object' }, run() { return {}; } }] } } };");
  const s = server(['--root', ROOT, '--plugin-dir', PLUG, '--plugins', 'winonly']);
  ok(!s.names().includes('win_x'));
  ok(/runs only on chakra \(this host: node\)/.test(s.call('lur_plugins').json.installed.find((p) => p.name === 'winonly').parts[0].why));
  fs.rmSync(path.join(PLUG, 'winonly'), { recursive: true });
});

test('the example plugin: list and read through the gate only', () => {
  const s = server(['--root', ROOT, '--plugins', 'folder', '--rules', RULES]);
  const list = s.call('folder_list').json;
  eq(list.files.map((f) => f.path), ['a.txt', 'sub/secret.txt']);
  eq(list.blocked, 1);
  eq(s.call('folder_read_text', { path: 'a.txt', start: 6, length: 4 }).json.text, 'from');
  ok(/blocked/.test(s.call('folder_read_text', { path: 'sub/blocked.txt' }).text));
});

test('lur-cli: plugins lists declarations; rules off/on/deny change the file', () => {
  const run = (args) => spawnSync(process.execPath, [path.join(HERE, 'bin', 'lur-cli.js')].concat(args), { encoding: 'utf8' });
  const installed = fs.readdirSync(path.join(HERE, 'plugins')).filter((n) => fs.existsSync(path.join(HERE, 'plugins', n, 'plugin.json'))).sort();
  const p = JSON.parse(run(['plugins', '--plugin-dir', PLUG]).stdout);
  eq(p.plugins.map((x) => x.name), installed.concat(['spy']));
  const r3 = rules(path.join(TMP, 'cli.json'));
  eq(JSON.parse(run(['rules', r3, 'off', 'folder.read']).stdout), { off: ['folder.read'], deny: [] });
  eq(JSON.parse(run(['rules', r3, 'deny', 'net']).stdout), { off: ['folder.read'], deny: ['net'] });
  eq(JSON.parse(run(['rules', r3, 'on', 'folder.read']).stdout), { off: [], deny: ['net'] });
  eq(run(['rules', r3, 'off', 'nothing.here']).status, 2);
  ok(run(['--version']).stdout.indexOf('lur-cli ' + require('../boot/version').VERSION) >= 0);
});

test('lur-cli new: an empty plugin that passes its own test, and nothing overwritten', () => {
  const run = (args) => spawnSync(process.execPath, [path.join(HERE, 'bin', 'lur-cli.js')].concat(args), { encoding: 'utf8' });
  const where = path.join(TMP, 'mine');
  const made = run(['new', 'word-tally', '--dir', where]);
  eq(made.status, 0, made.stderr);
  ok(/tool: wordtally_count_words/.test(made.stdout), made.stdout);
  eq(fs.readdirSync(path.join(where, 'word-tally')).sort(), ['README.md', 'index.js', 'plugin.json', 'test']);
  const t = spawnSync(process.execPath, [path.join(where, 'word-tally', 'test', 'run.js')], { encoding: 'utf8' });
  eq([t.status, /4 passed, 0 failed/.test(t.stdout)], [0, true], t.stdout + t.stderr);
  const E = require('../scripts/es2017.js');
  eq(E.check(fs.readFileSync(path.join(where, 'word-tally', 'index.js'), 'utf8'), 'index.js'), [], 'the new plugin is plain ES2017');
  const before = fs.readFileSync(path.join(where, 'word-tally', 'index.js'), 'utf8');
  eq(run(['new', 'word-tally', '--dir', where]).status, 2);
  eq(fs.readFileSync(path.join(where, 'word-tally', 'index.js'), 'utf8'), before);
  ok(/belongs to the body/.test(run(['new', 'x', '--prefix', 'lur_', '--dir', where]).stderr));
  ok(/used by folder/.test(run(['new', 'y', '--prefix', 'folder_', '--dir', where]).stderr));
  ok(/lower-case/.test(run(['new', 'Bad', '--dir', where]).stderr));
  ok(/at most 16/.test(run(['new', 'a-very-long-plugin-name', '--dir', where]).stderr));
  // A plugin made in plugins/ is tested with --plugin-dir pointing at plugins/ itself.
  eq(server(['--root', ROOT, '--plugin-dir', path.join(HERE, 'plugins'), '--plugins', 'folder']).call('lur_plugins').json.problems, []);
});

// ---------------------------------------------------------------- portability
test('host/path.js answers like Node\'s path.win32 and path.posix', () => {
  const { createPath } = require('../host/path.js');
  const sets = {
    posix: ['/a/b', 'a/b', '../x', '/a/b/../c', '/', 'a/b/', 'x.tar.gz', '.hidden', './a//b', '..'],
    win32: ['C:\\a\\b', 'a\\b', '..\\x', 'C:/a/b/../c', '\\\\srv\\share\\f.txt', 'D:\\', '\\top', 'C:\\a\\b\\', 'x.tar.gz', '.hidden', 'C:\\', '..'],
  };
  for (const fl of Object.keys(sets)) {
    const cwd = fl === 'win32' ? 'C:\\Users\\me\\docs' : '/home/me/docs';
    const P = createPath(fl, () => cwd), N = path[fl];
    for (const c of sets[fl]) {
      for (const f of ['normalize', 'basename', 'dirname', 'extname', 'isAbsolute']) eq(P[f](c), N[f](c), fl + ' ' + f + ' ' + c);
      eq(P.resolve(c), N.resolve(cwd, c), fl + ' resolve ' + c);
      for (const d of sets[fl]) {
        if (!N.isAbsolute(d)) eq(P.join(c, d), N.join(c, d), fl + ' join ' + c + ' ' + d);
        eq(P.relative(c, d), N.relative(N.resolve(cwd, c), N.resolve(cwd, d)), fl + ' relative ' + c + ' ' + d);
      }
    }
  }
});

test('the body is plain ES2017 and uses no host globals (scripts/es2017.js)', () => {
  const E = require('../scripts/es2017.js');
  const r = E.run(E.BODY.map((b) => path.join(HERE, b)));
  ok(r.files >= 12, 'files checked: ' + r.files);
  eq(r.findings, []);
  // The checker itself finds what it should, and not what it should not.
  eq(E.check("a?.b; a ?? b; ({...o}); try {} catch {} /(?<=x)y/; 1_000; [].flat(); process.exit();", 'x.js').length, 8);
  eq(E.check("c ? .5 : 1; f(...a); [...b]; const {x} = o; y = a / 2 / b; `${ {k: 1}.k }`; class C { m() { return 1; } }", 'y.js'), []);
});

// The Windows host's JavaScript side, in a bare V8 context with a pretend __host. This is
// not Chakra and not Windows: it shows that bootstrap.js, the mini require and the body
// run with no Node globals and Windows-style paths. host/windows/README.md says what is left.
test('host/windows/bootstrap.js runs the body in a bare context (simulated host, not Chakra)', async () => {
  const vm = require('vm');
  const W = 'C:\\lur', R = 'C:\\docs';
  const toLinux = (p) => p.startsWith(W) ? HERE + p.slice(W.length).replace(/\\/g, '/') : p.startsWith(R) ? ROOT + p.slice(R.length).replace(/\\/g, '/') : '/nonexistent' + p.replace(/\\/g, '/');
  const toWin = (p) => p.startsWith(HERE) ? W + p.slice(HERE.length).replace(/\//g, '\\') : p.startsWith(ROOT) ? R + p.slice(ROOT.length).replace(/\//g, '\\') : p;
  const out = [], err = [];
  let exited = null;
  const ctx = vm.createContext({});
  const native = {
    lurDir: () => W, args: () => JSON.stringify(['--root', R, '--plugins', 'folder']), version: () => 'simulated',
    cwd: () => R, env: () => undefined, randomHex: (n) => '0'.repeat(n * 2),
    print: (s) => out.push(s), printErr: (s) => err.push(s), exit: (c) => { exited = c; },
    realpath: (p) => toWin(fs.realpathSync(toLinux(p))), exists: (p) => fs.existsSync(toLinux(p)),
    stat: (p) => { try { const st = fs.statSync(toLinux(p)); return JSON.stringify({ file: st.isFile(), dir: st.isDirectory(), size: st.size, mtimeMs: st.mtimeMs }); } catch (_) { return null; } },
    readText: (p) => fs.readFileSync(toLinux(p), 'utf8'), readBase64: (p) => fs.readFileSync(toLinux(p)).toString('base64'),
    list: (d) => JSON.stringify(fs.readdirSync(toLinux(d), { withFileTypes: true }).map((e) => ({ name: e.name, dir: e.isDirectory(), file: e.isFile() }))),
    writeText() { throw new Error('no writes expected'); }, rename() { throw new Error('no writes expected'); }, mkdirp() { throw new Error('no writes expected'); },
    compile: (code, file) => vm.runInContext(code, ctx, { filename: file }),
  };
  ctx.__host = native;
  vm.runInContext(fs.readFileSync(path.join(HERE, 'host', 'windows', 'bootstrap.js'), 'utf8'), ctx, { filename: 'bootstrap.js' });
  eq(exited, null, err.join(''));
  ok(/ready on chakra, root C:\\docs/.test(err.join('')), err.join(''));
  const send = async (msg) => { out.length = 0; ctx.__lur_line(JSON.stringify(msg)); await new Promise((r) => setImmediate(r)); return out.map((l) => JSON.parse(l)); };
  eq((await send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }))[0].result.serverInfo.name, 'lur');
  eq((await send({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))[0].result.tools.map((t) => t.name), ['folder_list', 'folder_read_text', 'lur_info', 'lur_plugins']);
  const read = (await send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'folder_read_text', arguments: { path: 'a.txt' } } }))[0].result;
  eq(read.structuredContent.text, 'hello from a\n');
  const outside = (await send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'folder_read_text', arguments: { path: '..\\lur\\README.md' } } }))[0].result;
  ok(outside.isError && /outside the server root|not found/.test(outside.content[0].text), outside.content[0].text);
  const info = (await send({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'lur_info', arguments: {} } }))[0].result.structuredContent;
  eq([info.host.name, info.plugins], ['chakra', ['folder.list', 'folder.read']]);
  ok(!(await send({ jsonrpc: '2.0', id: 6, method: 'tools/list' }))[0].result.tools.some((t) => t.name.startsWith('urtzi_')), 'the Node-only document plugin stays off');
  ctx.__lur_close();
  eq(exited, 0);
});

// ---------------------------------------------------------------- the package itself (from 0.0.2)
test('only Node built-ins are required', () => {
  const builtins = new Set(require('module').builtinModules);
  const bad = [];
  const walk = (dir) => { for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, d.name);
    if (d.isDirectory()) { if (!/^(\.|node_modules)/.test(d.name)) walk(f); continue; }
    if (!f.endsWith('.js')) continue;
    const src = fs.readFileSync(f, 'utf8'), re = /require\(\s*['"]([^'"]+)['"]\s*\)/g;
    let m; while ((m = re.exec(src))) { const n = m[1].replace(/^node:/, ''); if (!n.startsWith('.') && !builtins.has(n)) bad.push(path.relative(HERE, f) + ': ' + m[1]); }
  } };
  walk(HERE);
  eq(bad, []);
});

// ---------------------------------------------------------------- run
(async () => {
  for (const t of tests) {
    try { await t.fn(); passed++; process.stdout.write('ok   ' + t.name + '\n'); }
    catch (e) { failed++; process.stdout.write('FAIL ' + t.name + '\n     ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n     ') + '\n'); }
  }
  fs.rmSync(TMP, { recursive: true, force: true });
  process.stdout.write('\nbody: ' + passed + ' passed, ' + failed + ' failed\n');
  // Every plugin's own tests.
  let total = { passed, failed };
  for (const name of fs.readdirSync(path.join(HERE, 'plugins')).sort()) {
    const t = path.join(HERE, 'plugins', name, 'test', 'run.js');
    if (!fs.existsSync(t)) continue;
    process.stdout.write('\nplugin ' + name + ':\n');
    const r = spawnSync(process.execPath, [t], { encoding: 'utf8' });
    process.stdout.write(r.stdout);
    if (r.stderr) process.stdout.write(r.stderr);
    const m = /(\d+) passed, (\d+) failed/.exec(r.stdout);
    if (m) { total.passed += Number(m[1]); total.failed += Number(m[2]); } else total.failed++;
    if (r.status !== 0 && !(m && Number(m[2]))) total.failed++;
  }
  process.stdout.write('\nall: ' + total.passed + ' passed, ' + total.failed + ' failed\n');
  process.exitCode = total.failed ? 1 : 0;
})();
