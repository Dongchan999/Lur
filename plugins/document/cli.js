// The document plugin's commands for the person: rendering and checking documents,
// verifying addresses, and the person's side of memory and schedule (accepting notes,
// confirming items). bin/lur-cli.js hands these commands here (plugin.json cli.commands).
//
//   render <file> [--width 760] [--commands] [--pretty] [--svg out.svg | --svg -]
//   query  <file> [--width 760] (--at N | --find TEXT | --region x,y,w,h | --overflow | --inspect x,y)
//   outline|report <file> [--width 760]
//   resolve <file> <urtzi://address> [--quote TEXT]
//   verify <urtzi://address…> [--root <folder>] [--role ROLE …] [--text]   (docs/ADDRESS.md)
//   board  <cards.json> [--width 900] [--explain]
//   memory <folder> list|propose|accept|reject|edit|forget|check|board ...   (docs/MEMORY.md)
//   plan <memory folder> list|add|confirm|reject|done|undone|cancel|edit|due ...   (docs/PLAN.md)
//   search <folder> <words...> [--limit 20]
//   snapshot <files or folders...> [--width 360,760] [--font f.ttf] [--out urtzi.snap.json]
//   check [urtzi.snap.json] [--update] [--text]   exit 1 when a layout changed
//
// main(argv, ctx): ctx.fetchPage(url) fetches a page for the person (the body's guards on
// addresses, size and time; no lease, since the person typed the address), and
// ctx.filesFor(root) is a read gate over a folder.
'use strict';
const fs = require('fs');
const path = require('path');
const core = require('./core');
const E = require('./engine/urtzi-engine.js');
const { usage } = core;
const { render, outline, resolve, report, query, board, readSource, SCHEMA } = core;
function parse(argv) {
  const o = { cmd: argv[0], file: null, width: null, readingWidth: 760 };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--width') o.width = Number(v());
    else if (a === '--sentences') o.sentences = Math.max(1, Math.min(30, Number(v()) | 0));
    else if (a === '--scope') { o.scope = v(); if (!['auto', 'page'].includes(o.scope)) throw usage('--scope must be auto or page'); }
    else if (a === '--reading-width') o.readingWidth = Number(v());
    else if (a === '--no-reading-width') o.readingWidth = 0;
    else if (a === '--commands') o.commands = true;
    else if (a === '--svg') o.svg = v();
    else if (a === '--pretty') o.pretty = true;
    else if (a === '--measure') o.measure = v();
    else if (a === '--font') o.font = v();
    else if (a === '--at') o.at = Number(v());
    else if (a === '--find') o.find = v();
    else if (a === '--region') o.region = v().split(',').map(Number);
    else if (a === '--inspect') o.inspect = v().split(',').map(Number);
    else if (a === '--overflow') o.overflow = true;
    else if (a === '--explain') o.explain = true;
    else if (a === '--quote') o.quote = v();
    else if (a.startsWith('--')) throw usage('unknown option ' + a);
    else if (!o.file) o.file = a;
    else if (o.cmd === 'resolve' && !o.address) o.address = a;
    else throw usage('unexpected argument ' + a);
  }
  if (o.width == null) o.width = o.cmd === 'board' ? 900 : 760;
  if (!(o.width > 0 && o.width < 100000)) throw usage('--width must be a positive number');
  if (o.region && (o.region.length !== 4 || o.region.some((n) => !Number.isFinite(n)))) throw usage('--region is x,y,w,h');
  if (o.at != null && !Number.isInteger(o.at)) throw usage('--at must be an integer UTF-16 offset');
  if (o.inspect && (o.inspect.length !== 2 || o.inspect.some((n) => !Number.isFinite(n)))) throw usage('--inspect is x,y (page coordinates)');
  return o;
}

// Memory commands are the person's side: only here can a note be accepted,
// rejected, edited or forgotten. See cli/memory.js and docs/MEMORY.md.
function memoryMain(argv) {
  const M = require('./lib/memory.js');
  const dir = argv[1], action = argv[2];
  if (!dir || !action) throw usage('memory <folder> list|propose|accept|reject|edit|forget|check|board');
  const o = { status: [], evidence: [], rest: [] };
  for (let i = 3; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--status') o.status.push(v());
    else if (a === '--topic') o.topic = v();
    else if (a === '--query') o.query = v();
    else if (a === '--text') o.text = v();
    else if (a === '--reason') o.reason = v();
    else if (a === '--limit') o.limit = Number(v());
    else if (a === '--out') o.out = v();
    else if (a === '--all') o.status = ['proposed', 'accepted', 'rejected'];
    else if (a === '--include-sensitive') o.includeSensitive = true;
    else if (a === '--evidence') {
      const e = v(), k = e.lastIndexOf('#urtzi://');
      if (k < 0) throw usage('--evidence is <file>#urtzi://...');
      o.evidence.push({ path: e.slice(0, k), address: e.slice(k + 1) });
    } else if (a === '--pretty') o.pretty = true;
    else if (a.startsWith('--')) throw usage('unknown option ' + a);
    else o.rest.push(a);
  }
  const id = () => { if (o.rest.length !== 1) throw usage(action + ' needs one note id'); return o.rest[0]; };
  const status = o.status.length ? o.status : undefined;
  let json;
  switch (action) {
    case 'list': json = M.search(dir, { query: o.query, topic: o.topic, status, limit: o.limit }); break;
    case 'propose': json = M.propose(dir, { text: o.text, topic: o.topic, evidence: o.evidence }, { by: 'human' }); break;
    case 'accept': json = M.decide(dir, id(), true, o.reason); break;
    case 'reject': json = M.decide(dir, id(), false, o.reason); break;
    case 'edit': json = M.edit(dir, id(), { text: o.text, topic: o.topic }); break;
    case 'forget': json = M.forget(dir, id()); break;
    case 'check': json = M.check(dir); break;
    case 'board': json = M.writeBoard(dir, { out: o.out, status, includeSensitive: o.includeSensitive }); break;
    default: throw usage('unknown memory action ' + action);
  }
  return { json, pretty: o.pretty };
}

// Schedule commands: the person's side of the planner (cli/plan.js, docs/PLAN.md).
function planMain(argv) {
  const Plan = require('./lib/plan.js');
  const dir = argv[1], action = argv[2];
  if (!dir || !action) throw usage('plan <memory folder> list|add|confirm|reject|done|undone|cancel|edit|due');
  const o = { rest: [], status: [] }, f = {};
  for (let i = 3; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--title') f.title = v();
    else if (a === '--start' || a === '--at') f.start = v();
    else if (a === '--end') f.end = v();
    else if (a === '--task') f.kind = 'task';
    else if (a === '--remind') f.remind = v().split(',').filter(Boolean).map(Number);
    else if (a === '--note') f.note = v();
    else if (a === '--place') f.place = v();
    else if (a === '--reason') o.reason = v();
    else if (a === '--query') o.query = v();
    else if (a === '--from') o.from = v();
    else if (a === '--to') o.to = v();
    else if (a === '--status') o.status.push(v());
    else if (a === '--all') o.status = require('./engine/planner.js').STATUSES.slice();
    else if (a === '--now') o.now = v();
    else if (a === '--since') o.since = v();
    else if (a === '--pretty') o.pretty = true;
    else if (a.startsWith('--')) throw usage('unknown option ' + a);
    else o.rest.push(a);
  }
  const id = () => { if (o.rest.length !== 1) throw usage(action + ' needs one item id'); return o.rest[0]; };
  let json;
  switch (action) {
    case 'list': json = Plan.list(dir, { query: o.query, from: o.from, to: o.to, status: o.status.length ? o.status : undefined, now: o.now }); break;
    case 'add': json = Plan.add(dir, f, { by: 'human', today: o.now }); break;
    case 'edit': {
      const ch = Object.assign({}, f);
      for (const k of ['start', 'end']) if (ch[k] && !require('./engine/planner.js').isWhen(ch[k])) ch[k] = require('./engine/planner.js').parseWhen(ch[k], (o.now || Plan.localNow()).slice(0, 10)) || ch[k];
      json = Plan.edit(dir, id(), ch); break;
    }
    case 'due': {
      const P = require('./engine/planner.js'), now = o.now || Plan.localNow();
      json = { now, due: P.due(Plan.load(dir).items, now, o.since || null), upcoming: P.upcoming(Plan.load(dir).items, now, 7) }; break;
    }
    case 'confirm': case 'reject': case 'done': case 'undone': case 'cancel': json = Plan.decide(dir, id(), action, o.reason); break;
    default: throw usage('unknown plan action ' + action);
  }
  return { json, pretty: o.pretty };
}
function searchMain(argv, ctx) {
  const dir = argv[1];
  const o = { words: [] };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--limit') o.limit = Number(argv[++i]);
    else if (argv[i] === '--pretty') o.pretty = true;
    else o.words.push(argv[i]);
  }
  if (!dir || !o.words.length) throw usage('search <folder> <words...>');
  const out = require('./lib/search.js').search(ctx.filesFor(path.resolve(dir)), { query: o.words.join(' '), limit: o.limit });
  delete out.sensitive;
  return { json: out, pretty: o.pretty };
}

// The person checks the addresses an answer rests on, in the original files.
//   verify <address…> [--root <folder>] [--role ROLE]…   roles pair with addresses in order
function verifyMain(argv) {
  const o = { addresses: [], roles: [], root: process.cwd() };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i], v = () => { if (i + 1 >= argv.length) throw usage(a + ' needs a value'); return argv[++i]; };
    if (a === '--root') o.root = v();
    else if (a === '--role') o.roles.push(v());
    else if (a === '--text') o.text = true;
    else if (a === '--pretty') o.pretty = true;
    else if (a.startsWith('--')) throw usage('unknown option ' + a);
    else o.addresses.push(a);
  }
  if (!o.addresses.length) throw usage('verify <urtzi://address…> [--root <folder>] [--role ROLE …] [--text]');
  const root = path.resolve(o.root), opened = new Map();
  const open = (parsed) => {
    if (parsed.doc == null) throw core.fail('this address names no document; use resolve <file> <address>');
    if (!opened.has(parsed.doc)) {
      const file = path.resolve(root, parsed.doc);
      if (!fs.existsSync(file)) throw core.fail('file not found: ' + parsed.doc + ' (under ' + root + ')');
      opened.set(parsed.doc, render(Object.assign(readSource(file), { doc: parsed.doc }), { width: 760, readingWidth: 760 }));
    }
    return opened.get(parsed.doc);
  };
  const out = core.review(o.addresses.map((address, i) => ({ address, role: o.roles[i] })), open);
  if (!o.text) return { json: out, pretty: o.pretty };
  const lines = [out.status === 'confirmed' ? '확인됨: 모든 근거가 원본 그대로입니다.' : '재확인 필요: ' + out.counts.recheck + '개 근거가 원본과 다르거나 열 수 없습니다.'];
  for (const it of out.items) {
    lines.push('', '- ' + core.reviewLine(it));
    if (it.reason) lines.push('  ' + it.reason);
    if (it.now) lines.push('  지금 ' + (it.where || '') + ': ' + JSON.stringify(it.now.value) + ' (다른 항목일 수 있음)');
    if (it.context && it.review === 'ok') {
      if (it.context.line != null) lines.push('  줄: ' + it.context.line);
      lines.push('  앞: ' + it.context.before, '  뒤: ' + it.context.after);
    }
    for (const c of it.candidates || []) lines.push('  후보 ' + (c.where || c.start + '-' + c.end) + ': ' + (c.context && c.context.line != null ? c.context.line : (c.context ? c.context.before + ' [' + c.text + '] ' + c.context.after : c.text)), '    ' + c.address);
  }
  return { text: lines.join('\n'), exit: out.status === 'confirmed' ? 0 : 1 };
}

function main(argv, ctx) {
  if (argv[0] === 'memory') return memoryMain(argv);
  if (argv[0] === 'plan') return planMain(argv);
  if (argv[0] === 'search') return searchMain(argv, ctx);
  if (argv[0] === 'verify') return verifyMain(argv);
  if (argv[0] === 'snapshot' || argv[0] === 'check') return require('./lib/snapshot.js').main(argv);
  if (!['render', 'query', 'board', 'outline', 'resolve', 'report'].includes(argv[0])) throw usage('command must be render, query, outline, report, resolve, verify, board, snapshot, check, memory, plan or search');
  const o = parse(argv);
  if (!o.file) throw usage('missing input file');
  if (o.cmd === 'resolve' && !o.address) throw usage('resolve needs an urtzi:// address after the file');
  const finish = (src) => {
    if (o.cmd === 'board') return { json: board(o.file, o), pretty: o.pretty };
    const r = render(src, o);
    if (o.cmd === 'render' && o.svg) {
      // the paint commands as an SVG file; the JSON says where it went (cli/svg.js)
      const svg = require('./lib/svg.js').toSvg(r.commands, { width: o.width, height: r.out.height, images: r.doc.imageSources, title: r.out.source.name });
      if (o.svg === '-') return { text: svg.replace(/\n$/, '') };
      fs.writeFileSync(o.svg, svg);
      return { json: { schema: SCHEMA + '#svg', svg: path.resolve(o.svg), bytes: Buffer.byteLength(svg), width: o.width, height: r.out.height,
        source: r.out.source, measure: r.out.measure }, pretty: o.pretty };
    }
    const out = o.cmd === 'render' ? r.out : o.cmd === 'outline' ? outline(r) : o.cmd === 'resolve' ? resolve(r, o.address, o.quote) :
      o.cmd === 'report' ? report(r, o) : query(r, o);
    return { json: out, pretty: o.pretty };
  };
  // A web address is fetched (static HTML only, see cli/web.js); everything else is a file.
  if (/^https?:\/\//i.test(o.file) && o.cmd !== 'board') {
    const W = require('./lib/web.js');
    return ctx.fetchPage(o.file).then((page) => finish(W.sourceFromPage(page, o.scope)));
  }
  if (!fs.existsSync(o.file)) { const e = new Error('file not found: ' + o.file); e.input = true; throw e; }
  // Addresses made here name the file relative to the current folder.
  return finish(o.cmd === 'board' ? null : Object.assign(readSource(o.file), { doc: core.docOf(o.file, process.cwd()) }));
}

module.exports = { main, version: () => core.VERSION + ' engine ' + E.version };
