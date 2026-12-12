// Laying a source out with the Urtzi engine (engine/urtzi-engine.js) and reading the
// result: render (line boxes with source offsets), outline, query, report, board.
// Deterministic: field solving runs by evaluation budget, never by wall clock.
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../engine/urtzi-engine.js');
const C = require('../engine/urtzi-chart.js');
const V = require('./version.js');
const { usage } = require('./errors.js');
const { fontSize, loadMeasure, missingGlyphs } = require('./measure.js');
const { provenanceOf } = require('./provenance.js');
const { addressOf } = require('./address.js');

const MAX_SOLVE_ROUNDS = 400;
function round(v) { return Math.round(v * 100) / 100; }

// Mirrors the app's engine/native-document.js so every host follows one path.
function openDocument(src) {
  if (src.type !== 'txt') {
    const html = src.type === 'svg' ? '<body style="margin:0">' + src.text + '</body>' : src.text;
    return E.loadDocument(html, { selectable: true, tableView: C.tableView });
  }
  const doc = E.loadDocument('<body style="padding:24px;font-family:Malgun Gothic;line-height:1.65"></body>');
  doc.plainText = src.text.replace(/\r\n?/g, '\n');
  const cs = doc.rootBox.cs;
  let offset = 0;
  doc.rootBox.children = doc.plainText.split('\n').map((text, i) => {
    const run = { text, cs, offset };
    offset += text.length + 1;
    return { id: i + 2, kind: 'text', literal: true, inlines: [run], cs, x: 0, y: 0, w: 0, h: 0, lines: [] };
  });
  return doc;
}

function layout(doc, width, measure, readingWidth) {
  E.layoutDocument(doc, width, measure, { budget: 0, readingWidth: readingWidth || undefined });
  let rounds = 0, converged = true;
  for (; rounds < MAX_SOLVE_ROUNDS; rounds++) {
    const r = E.solveStep(doc, { budget: 200 });
    converged = r.converged;
    if (r.converged) break;
  }
  return { rounds, converged, commands: E.paintDocument(doc, { selectable: true }) };
}

function collectWarnings(doc) {
  const out = [];
  for (const box of E.walkBoxes(doc.rootBox))
    if (box.replaced && box.replaced.warnings) for (const w of box.replaced.warnings) out.push(w);
  return out;
}

// Consecutive text commands on one baseline form one visual line. Paint order is box by
// box, so neighbouring cards at the same height do not merge.
function linesOf(commands, plain) {
  const lines = [];
  let cur = null;
  for (const c of commands) {
    if (c.t !== 'text' || c.offset == null) { if (c.t !== 'text') cur = null; continue; }
    const lh = c.lineHeight || fontSize(c.font) * 1.4;
    const right = c.x + (c.width || 0);
    if (cur && cur.mid === c.y && cur.h === lh && c.offset >= cur.end && c.x >= cur.right - 0.5) {
      cur.right = Math.max(cur.right, right); cur.end = c.offset + c.text.length; cur.frags.push(c);
    } else {
      cur = { mid: c.y, h: lh, left: c.x, right, start: c.offset, end: c.offset + c.text.length, frags: [c] };
      lines.push(cur);
    }
  }
  return lines.map((l) => {
    const line = { x: round(l.left), y: round(l.mid - l.h / 2), w: round(l.right - l.left), h: round(l.h),
      start: l.start, end: l.end, text: plain.slice(l.start, l.end).replace(/\n/g, ' '), font: l.frags[0].font };
    if (l.frags[0].table) line.table = l.frags[0].table;
    return line;
  });
}

function overflowOf(lines, commands, width) {
  const out = [];
  for (const l of lines)
    if (!l.table && (l.x < -0.5 || l.x + l.w > width + 0.5))
      out.push({ kind: 'line', start: l.start, end: l.end, x: l.x, w: l.w, by: round(Math.max(-l.x, l.x + l.w - width)) });
  for (const c of commands)
    if (c.t === 'tableBar' && c.range > 0) out.push({ kind: 'tableScroll', table: c.table, hidden: round(c.range) });
  return out;
}

// opts: { width, readingWidth, font?, measure? (command line only), commands? }
function render(src, opts) {
  const measure = loadMeasure(opts.measure, opts.font);
  const doc = openDocument(src);
  const width = opts.width;
  const run = layout(doc, width, measure, opts.readingWidth);
  const plain = doc.plainText || '';
  const lines = linesOf(run.commands, plain);
  const out = {
    schema: V.SCHEMA,
    engine: E.version, cli: V.VERSION,
    source: Object.assign({ name: src.name || path.basename(src.file), doc: src.doc || '-', type: src.type, bytes: src.bytes, sha256: src.sha256, version: src.version },
      src.kind ? { kind: src.kind } : {}, src.detected ? { detected: src.detected } : {},
      // parts of the document Lur could not read (pictures, drawings, …), so nobody assumes they were seen
      src.skipped && src.skipped.length ? { skipped: src.skipped } : {}),
    provenance: provenanceOf(src),
    viewport: { width, readingWidth: opts.readingWidth || null },
    measure: measure.font ? Object.assign({ kind: measure.kind, exact: true, font: measure.font }, missingGlyphs(measure, plain)) : { kind: measure.kind, exact: measure.kind !== 'approx' },
    solve: { rounds: run.rounds, converged: run.converged },
    height: round(doc.height),
    text: plain,
    lines,
    overflow: overflowOf(lines, run.commands, width),
    warnings: collectWarnings(doc),
    stats: { commands: run.commands.length, lines: lines.length, characters: plain.length },
  };
  if (opts.commands) out.commands = run.commands;
  return { out, lines, measure, commands: run.commands, plain, doc, src };
}

// Headings, tables, images and links in document order, each with a source range, its
// place on screen and an address an agent can cite and a person can open.
function outline(r) {
  const { out, lines, plain, doc, commands } = r;
  const hash = out.source;
  const lineAt = (o) => lines.find((l) => o >= l.start && o < l.end) || null;
  const rangeOf = (box) => {
    let s = Infinity, e = -Infinity;
    for (const b of E.walkBoxes(box)) for (const run of b.inlines || [])
      if (run.offset != null && run.text) { s = Math.min(s, run.offset); e = Math.max(e, run.offset + run.text.length); }
    return s <= e ? { start: s, end: e } : null;
  };
  const place = (range) => { const l = range && lineAt(range.start); return l ? { x: l.x, y: l.y } : null; };
  const textOf = (range) => plain.slice(range.start, range.end).replace(/\s+/g, ' ').trim();
  const boxOfNode = new Map();
  for (const b of E.walkBoxes(doc.rootBox)) if (b.node && !boxOfNode.has(b.node)) boxOfNode.set(b.node, b);
  const images = commands.filter((c) => c.t === 'image');
  const items = [];
  const headings = [];
  for (const b of E.walkBoxes(doc.rootBox)) {
    const tag = b.node && b.node.tag;
    if (tag && /^h[1-6]$/.test(tag)) {
      const range = rangeOf(b);
      if (!range) continue;
      const item = { kind: 'heading', level: Number(tag[1]), text: textOf(range), start: range.start, end: range.end,
        at: place(range), address: addressOf(hash, plain, range.start, range.end) };
      if (b.node.attrs && b.node.attrs.id) item.id = b.node.attrs.id;
      items.push(item); headings.push(item);
    } else if (b.grid) {
      const range = rangeOf(b);
      const cap = b.grid.caption ? rangeOf(b.grid.caption) : null;
      const item = { kind: 'table', rows: b.grid.rows.length, cols: b.grid.count || 0, chart: !!b.grid.chart,
        caption: cap ? textOf(cap) : null };
      if (range) Object.assign(item, { start: range.start, end: range.end, at: place(range), address: addressOf(hash, plain, range.start, range.end) });
      items.push(item);
    } else if (b.replaced && b.replaced.ref) {
      const c = images.find((i) => i.ref === b.replaced.ref);
      const item = { kind: 'image', alt: b.replaced.alt || (b.node && b.node.attrs && b.node.attrs.alt) || null,
        at: c ? { x: round(c.x), y: round(c.y), w: round(c.w), h: round(c.h) } : null };
      const fig = b.node && b.node.parent && b.node.parent.tag === 'figure' ? b.node.parent : null;
      const capNode = fig && (fig.children || []).find((n) => n.tag === 'figcaption');
      const capRange = capNode && boxOfNode.get(capNode) ? rangeOf(boxOfNode.get(capNode)) : null;
      if (capRange) item.caption = { text: textOf(capRange), start: capRange.start, end: capRange.end, address: addressOf(hash, plain, capRange.start, capRange.end) };
      items.push(item);
    }
  }
  // Links: neighbouring text pieces with the same target form one link.
  const links = [];
  for (const c of commands) {
    if (c.t !== 'text' || !c.href || c.offset == null) continue;
    const last = links[links.length - 1];
    if (last && last.href === c.href && c.offset <= last.end + 1) last.end = Math.max(last.end, c.offset + c.text.length);
    else links.push({ href: c.href, start: c.offset, end: c.offset + c.text.length, at: { x: round(c.x), y: round(c.y - (c.lineHeight || 0) / 2) } });
  }
  for (const l of links) { l.text = textOf(l); l.address = addressOf(hash, plain, l.start, l.end); }
  return {
    schema: V.OUTLINE_SCHEMA, engine: E.version, cli: V.VERSION,
    source: out.source, provenance: out.provenance, viewport: out.viewport, measure: out.measure,
    height: out.height, characters: plain.length,
    counts: { headings: headings.length, tables: items.filter((i) => i.kind === 'table').length,
      images: items.filter((i) => i.kind === 'image').length, links: links.length },
    items, links,
    note: out.source.type === 'txt' ? 'Plain text has no headings; use query --find or --region to read parts.' : undefined,
  };
}

function charRect(line, offset, measure) {
  for (const f of line.fragsSrc) {
    if (offset < f.offset || offset >= f.offset + f.text.length) continue;
    const k = offset - f.offset;
    const x0 = f.x + measure(f.font, f.text.slice(0, k));
    const x1 = f.x + measure(f.font, f.text.slice(0, k + 1));
    return { x: round(x0), y: line.y, w: round(x1 - x0), h: line.h };
  }
  return null;
}
function attachFrags(lines, commands) {
  const frags = commands.filter((c) => c.t === 'text' && c.offset != null);
  for (const l of lines) l.fragsSrc = frags.filter((f) => f.offset >= l.start && f.offset < l.end && Math.abs(f.y - (l.y + l.h / 2)) < 0.01);
}
// opts: exactly one of at, find, region, overflow, inspect (command line only)
function query(r, opts) {
  const { out, lines, measure, commands, plain } = r;
  attachFrags(lines, commands);
  const strip = (l) => ({ x: l.x, y: l.y, w: l.w, h: l.h, start: l.start, end: l.end, text: l.text });
  const base = { schema: V.SCHEMA + '#query', source: out.source, provenance: out.provenance, viewport: out.viewport, measure: out.measure };
  if (opts.inspect) {
    // The boxes under a point and the line there, with why it ends where it does (engine/inspect.js, F12 in the app).
    const I = require('../engine/inspect.js');
    return Object.assign(base, { inspect: I.at(r.doc, plain, opts.inspect[0], opts.inspect[1]) });
  }
  if (opts.at != null) {
    const n = opts.at;
    if (!(n >= 0 && n < plain.length)) throw usage('--at must be within 0..' + (plain.length - 1));
    const line = lines.find((l) => n >= l.start && n < l.end);
    return Object.assign(base, { at: n, char: plain[n], line: line ? strip(line) : null, rect: line ? charRect(line, n, measure) : null,
      address: line ? addressOf(out.source, plain, line.start, line.end) : null });
  }
  if (opts.find != null) {
    const hits = [];
    for (let i = plain.indexOf(opts.find); i >= 0 && opts.find; i = plain.indexOf(opts.find, i + 1)) {
      const end = i + opts.find.length, rects = [];
      for (const l of lines) {
        if (l.end <= i || l.start >= end) continue;
        const a = charRect(l, Math.max(i, l.start), measure), b = charRect(l, Math.min(end, l.end) - 1, measure);
        if (a && b) rects.push({ x: a.x, y: l.y, w: round(b.x + b.w - a.x), h: l.h });
      }
      hits.push({ start: i, end, rects, address: addressOf(out.source, plain, i, end) });
      if (hits.length >= 1000) break;
    }
    return Object.assign(base, { find: opts.find, count: hits.length, hits });
  }
  if (opts.region) {
    const [x, y, w, h] = opts.region;
    const hit = lines.filter((l) => l.x < x + w && l.x + l.w > x && l.y < y + h && l.y + l.h > y).sort((a, b) => a.start - b.start);
    return Object.assign(base, { region: { x, y, w, h }, lines: hit.map(strip), text: hit.map((l) => l.text).join('\n') });
  }
  if (opts.overflow) return Object.assign(base, { overflow: out.overflow });
  throw usage('query needs --at, --find, --region, --overflow or --inspect');
}

// The reader worker (engine/reader-worker.js): key sentences, key words, dates and
// figures with source offsets and urtzi:// addresses, read on this PC with no AI.
function report(r, o) {
  const Rw = require('../engine/reader-worker.js');
  const ol = outline(r);
  const rep = Rw.report(r.plain, { headings: ol.items.filter((i) => i.kind === 'heading'), sentences: (o && o.sentences) || 5 });
  const hash = r.out.source;
  for (const list of [rep.sentences, rep.dates, rep.figures, rep.headings])
    for (const item of list) item.address = addressOf(hash, r.plain, item.start, item.end);
  return Object.assign({ schema: V.REPORT_SCHEMA, engine: E.version, cli: V.VERSION, source: r.out.source, provenance: r.out.provenance,
    links: ol.counts.links, tables: ol.counts.tables }, rep, { schema: V.REPORT_SCHEMA });
}

// Balanced card placement (engine layoutBoard).
function board(file, opts) { return boardFrom(JSON.parse(fs.readFileSync(file, 'utf8')), opts); }
function boardFrom(input, opts) {
  const cards = Array.isArray(input) ? input : input.cards;
  if (!Array.isArray(cards)) throw usage('board input must be an array of cards or {cards:[...]}');
  for (const c of cards) if (typeof c.id !== 'string' || !(c.w > 0) || !(c.h > 0)) throw usage('each card needs string id, w > 0, h > 0');
  const o = Object.assign({}, input.options || {});
  const r = E.layoutBoard(cards, opts.width, o);
  const out = {
    schema: V.BOARD_SCHEMA, engine: E.version, cli: V.VERSION, width: opts.width,
    height: round(r.items.reduce((m, i) => Math.max(m, i.y + i.h), 0)),
    movedFraction: r.movedFraction == null ? null : r.movedFraction,
    items: r.items.map((i) => ({ id: i.id, x: round(i.x), y: round(i.y), w: i.w, h: i.h })),
  };
  if (opts.explain) { out.explain = {}; for (const i of r.items) out.explain[i.id] = r.explain(i.id); }
  return out;
}

module.exports = { render, outline, query, report, board, boardFrom, round };
