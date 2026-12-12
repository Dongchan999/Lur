#!/usr/bin/env node
// The person's command line for Lur. The body's own commands are here: the person's rules
// (grades, leases, switching plugins off) and the list of installed plugins. Every other
// command belongs to the plugin whose plugin.json lists it under cli.commands (the document
// plugin's are render, query, outline, report, resolve, verify, board, memory, plan, search,
// snapshot and check).
//
//   node bin/lur-cli.js rules <rules.json> init|show|grade|ungrade|grant|revoke|check|off|on|deny|undeny ...   (docs/RULES.md)
//   node bin/lur-cli.js plugins [--plugin-dir <folder>] [--pretty]    what each installed plugin declares (no plugin code runs)
//   node bin/lur-cli.js new <name> [--dir <folder>] [--prefix <x_>]    an empty plugin with a test (default folder: plugins/)
//   node bin/lur-cli.js <plugin command> ...                           e.g. render <file>, memory <folder> accept <id>
//   node bin/lur-cli.js --version
'use strict';
const host = require('../host/node.js');
const V = require('../boot/version.js');
const Catalog = require('../boot/catalog.js');
const { pluginDirs } = require('../boot/server.js');
const { createRules } = require('../policy/rules.js');
const { createPolicy } = require('../policy/index.js');
const { createNet } = require('../policy/net.js');
const { usage } = require('../kernel/errors.js');
const Scaffold = require('../boot/scaffold.js');

function catalogFor(argv) {
  const dirs = [];
  for (let i = 0; i < argv.length - 1; i++) if (argv[i] === '--plugin-dir') dirs.push(host.path.resolve(argv[i + 1]));
  return Catalog.scan(host, pluginDirs(host, { pluginDirs: dirs }));
}

// Rules commands: the person grades files, grants or revokes leases, switches plugins off.
function rulesMain(argv) {
  const catalog = catalogFor(argv);
  const leases = [];
  for (const p of catalog.plugins) for (const a of p.manifest.leases) if (leases.indexOf(a) < 0) leases.push(a);
  const Rl = createRules(host, leases);
  const file = argv[1], action = argv[2];
  if (!file || !action) throw usage('rules <rules.json> init|show|grade|ungrade|grant|revoke|check|off|on|deny|undeny');
  const o = { rest: [] };
  for (let i = 3; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--root') o.root = v();
    else if (a === '--as') o.as = v();
    else if (a === '--scope') o.scope = v();
    else if (a === '--for') o.for = v();
    else if (a === '--note') o.note = v();
    else if (a === '--default') o.default = v();
    else if (a === '--plugin-dir') v();
    else if (a === '--clean-only') o.cleanOnly = true;
    else if (a === '--pretty') o.pretty = true;
    else if (a.startsWith('--')) throw usage('unknown option ' + a);
    else o.rest.push(a);
  }
  const one = (what) => { if (o.rest.length !== 1) throw usage(action + ' needs one ' + what); return o.rest[0]; };
  const load = () => { const r = Rl.read(file); if (!r) throw usage('no rules file at ' + file + '; run rules ' + file + ' init --root <folder>'); return r; };
  const plugins = (r) => { r.plugins = r.plugins || {}; r.plugins.off = r.plugins.off || []; r.plugins.deny = r.plugins.deny || []; return r.plugins; };
  const known = (name) => {
    const dot = name.indexOf('.'), p = catalog.plugins.find((x) => x.manifest.name === (dot > 0 ? name.slice(0, dot) : name));
    if (!p || (dot > 0 && !p.manifest.parts.some((q) => q.name === name.slice(dot + 1)))) throw usage('no installed plugin or part ' + name + ' (see: plugins)');
  };
  let r, json;
  switch (action) {
    case 'init':
      if (host.fs.exists(file)) throw usage('rules file already exists: ' + file);
      r = Rl.empty(o.root || host.path.dirname(host.path.resolve(file)));
      if (o.default) { if (!Rl.GRADES.includes(o.default)) throw usage('--default must be ' + Rl.GRADES.join(', ')); r.default = o.default; }
      json = Rl.write(file, r); break;
    case 'show': {
      const rules = load();
      json = Rl.summary(rules);
      json.expired = rules.leases.length - json.leases.length;
      break;
    }
    case 'grade': {
      if (!Rl.GRADES.includes(o.as)) throw usage('grade needs --as ' + Rl.GRADES.join('|'));
      r = load(); const p = one('path pattern');
      r.grades = r.grades.filter((g) => g.path !== p).concat([{ path: p, grade: o.as }]);
      json = Rl.write(file, r); break;
    }
    case 'ungrade': { r = load(); const p = one('path pattern'); const n = r.grades.length;
      r.grades = r.grades.filter((g) => g.path !== p); if (r.grades.length === n) throw usage('no grade rule for ' + p);
      json = Rl.write(file, r); break; }
    case 'grant': {
      const act = one('action');
      if (!Rl.ACTIONS.includes(act)) throw usage('action must be ' + Rl.ACTIONS.join(', '));
      r = load();
      const now = Date.now(), until = new Date(now + Rl.parseDuration(o.for || '2h')).toISOString();
      const next = 1 + r.leases.reduce((m, l) => Math.max(m, Number(String(l.id).slice(1)) || 0), 0);
      const lease = { id: 'l' + next, action: act, scope: o.scope || null, until, cleanOnly: !!o.cleanOnly, granted: new Date(now).toISOString(), note: o.note || null };
      if (!lease.scope) delete lease.scope;
      r.leases.push(lease); Rl.write(file, r); json = lease; break;
    }
    case 'revoke': { r = load(); const id = one('lease id'); const n = r.leases.length;
      r.leases = r.leases.filter((l) => l.id !== id && !(id === 'all'));
      if (r.leases.length === n) throw usage('no lease ' + id);
      Rl.write(file, r); json = { revoked: id, left: r.leases.length }; break; }
    case 'check': { r = load(); const p = host.path.resolve(one('file'));
      json = { file: p, relative: Rl.relative(r, p), grade: Rl.gradeOf(r, p), label: Rl.LABEL[Rl.gradeOf(r, p)] }; break; }
    // Switch a plugin ("folder") or one part ("document.web") off, or back on.
    case 'off': case 'on': {
      const name = one('plugin or plugin.part'); known(name);
      r = load(); const pl = plugins(r);
      pl.off = pl.off.filter((n) => n !== name).concat(action === 'off' ? [name] : []);
      Rl.write(file, r); json = Rl.summary(r).plugins; break;
    }
    // Deny a capability (read, write, net) to every plugin, or allow it again.
    case 'deny': case 'undeny': {
      const cap = one('capability');
      if (Rl.CAPABILITIES.indexOf(cap) < 0) throw usage('capability must be ' + Rl.CAPABILITIES.join(', '));
      r = load(); const pl = plugins(r);
      pl.deny = pl.deny.filter((c) => c !== cap).concat(action === 'deny' ? [cap] : []);
      Rl.write(file, r); json = Rl.summary(r).plugins; break;
    }
    default: throw usage('unknown rules action ' + action);
  }
  return { json, pretty: o.pretty };
}

// What each installed plugin declares, read from plugin.json without running its code.
function pluginsMain(argv) {
  const catalog = catalogFor(argv);
  return { json: { lur: V.VERSION, plugins: catalog.plugins.map((p) => Object.assign({ folder: p.dir }, p.manifest)), problems: catalog.problems },
    pretty: argv.indexOf('--pretty') >= 0 };
}

// What a plugin's command line gets from the body.
function cliContext() {
  const testPrivate = host.env('LUR_TEST_ALLOW_PRIVATE') === '1' || host.env('URTZI_TEST_ALLOW_PRIVATE') === '1';
  const net = host.net ? createNet({ host, policy: null, agent: 'Lur/' + V.VERSION + ' (static reader; no scripts)' }) : null;
  return {
    host: { name: host.name, version: host.version },
    // The person typed the address: the address, size and time guards apply; no lease is asked.
    fetchPage: (url) => net ? net.fetchPage(url, { allowPrivate: testPrivate }) : Promise.reject(new Error('this host has no network')),
    // A read gate over a folder: root boundary and size; no rules file, so no grades.
    filesFor: (root) => createPolicy({ host, root: host.fs.realpath(root), maxBytes: 2000000, rulesFile: null }).files,
  };
}

// An empty plugin that passes its own test.
function newMain(argv) {
  let name = null, dir = null, prefix = null;
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--dir') dir = host.path.resolve(v());
    else if (a === '--prefix') prefix = v();
    else if (a === '--plugin-dir') v();
    else if (a.startsWith('--')) throw usage('unknown option ' + a);
    else if (name) throw usage('new takes one name');
    else name = a;
  }
  const lurDir = host.path.join(__dirname, '..');
  const plan = Scaffold.plan({ host, usage, name, prefix, dir: dir || host.path.join(lurDir, 'plugins'), lurDir, installed: catalogFor(argv).plugins });
  const files = Scaffold.write(host, plan);
  return { text: 'made ' + plan.dir + ' (' + files.join(', ') + ')\n' +
    'tool: ' + plan.tool + '\n' +
    'next: node ' + host.path.join(plan.dir, 'test', 'run.js') + '\n' +
    '      node ' + host.path.join(lurDir, 'bin', 'lur.js') + ' --root <folder> ' + (dir ? '--plugin-dir ' + dir + ' ' : '') + '--plugins ' + name };
}

function main(argv) {
  if (argv[0] === 'rules') return rulesMain(argv);
  if (argv[0] === 'new') return newMain(argv);
  if (argv[0] === 'plugins') return pluginsMain(argv);
  const catalog = catalogFor(argv);
  if (argv[0] === '--version') {
    const parts = ['lur-cli ' + V.VERSION];
    for (const p of catalog.plugins) parts.push(p.manifest.name + ' ' + p.manifest.version);
    const doc = catalog.plugins.find((p) => p.manifest.name === 'document');
    if (doc) { const c = require(host.path.join(doc.dir, doc.manifest.cli.main)); if (c.version) parts[1] = 'document ' + c.version(); }
    return { text: parts.join(', ') };
  }
  const owner = catalog.plugins.find((p) => p.manifest.cli && p.manifest.cli.commands.indexOf(argv[0]) >= 0);
  if (!owner) {
    const all = ['rules', 'plugins', 'new'];
    for (const p of catalog.plugins) if (p.manifest.cli) for (const c of p.manifest.cli.commands) all.push(c);
    throw usage('command must be ' + all.join(', '));
  }
  const cli = require(host.path.join(owner.dir, owner.manifest.cli.main));
  return cli.main(argv, cliContext());
}

module.exports = { main };

if (require.main === module) {
  try {
    Promise.resolve(main(process.argv.slice(2))).then((r) => {
      process.stdout.write(r.text ? r.text + '\n' : JSON.stringify(r.json, null, r.pretty ? 2 : 0) + '\n');
      if (r.exit) process.exitCode = r.exit;   // check: 1 when a layout changed
    }, fail);
  } catch (e) { fail(e); }
}
function fail(e) {
  process.stderr.write('lur: ' + e.message + '\n');
  if (e.usage) process.stderr.write('usage: node bin/lur-cli.js rules|plugins|new <name>, or a plugin command: render|query|outline|report|resolve|board <file or http(s) address> [options], memory, plan, search, snapshot <files>, check [snapshot]\n');
  process.exit(e.usage ? 2 : e.web ? 4 : 3);
}
