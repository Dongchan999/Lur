// urtzi:// citation addresses (docs/ADDRESS.md).
//
//   urtzi://<document>@<version>/<kind>/<locator>~<check>
//
//   document  the file, relative to the root, with / between folders ("-" when there is no file)
//   version   16 hex: the reader's content hash of the document (not of the file's bytes,
//             so saving a workbook again without changes keeps the version)
//   kind      how the format reader finds the place:
//               cell   매출현황!C8          one cell of a workbook, by sheet name
//               lines  12-14:120-158        lines 12 to 14 (by the source's own line breaks),
//                                           and UTF-16 offsets 120 to 158 for highlighting
//               text   120-158              UTF-16 offsets into the document's reading text
//   check     8 hex of sha256 of what the place held: the text, or the cell as displayed
//
// An address points at one place. An answer may carry several addresses (value, labels, unit).
//
// Rule: an address is never silently reused after the document changed. When the version
// differs, resolve says "changed" (recheck needed). For text it may show candidates: where
// the cited text is now, with what comes before and after. A person confirms and cites anew.
//
// Old addresses (urtzi://<16 hex of the file bytes>/<start>-<end>~<check>, Urtzi MCP 0.9.4)
// are still read, under the same rule.
'use strict';
const crypto = require('crypto');
const { usage } = require('./errors.js');
const V = require('./version.js');

const KINDS = ['cell', 'lines', 'text'];
const LEGACY = /^urtzi:\/\/([0-9a-f]{16})\/(\d+)-(\d+)(?:~([0-9a-f]{8}))?$/;
const V2 = /^urtzi:\/\/(.+)@([0-9a-f]{16})\/(cell|lines|text)\/(.+)~([0-9a-f]{8})$/;
const CELL = /^(.+)!([A-Z]{1,3})([1-9]\d{0,6})$/;
const RELOCATE_BUDGET = 20000000;   // characters hashed while searching without a quote
const MAX_CANDIDATES = 5;

function sha256(text) { return crypto.createHash('sha256').update(text, 'utf8').digest('hex'); }
const short = (text) => sha256(text).slice(0, 8);

// Only characters that would break the address or be lost when it is copied are escaped;
// Korean and other letters stay readable.
function escapePart(s) {
  return String(s).replace(/[%@~#?\s\u0000-\u001f]/g, (c) => c.charCodeAt(0) < 128 ? '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0') : encodeURIComponent(c));
}
function unescapePart(s) { return String(s).replace(/(?:%[0-9A-Fa-f]{2})+/g, (m) => { try { return decodeURIComponent(m); } catch (_) { return m; } }); }
function escapeDoc(doc) { return doc == null || doc === '' ? '-' : String(doc).split('/').map(escapePart).join('/'); }

// ---------------------------------------------------------------- making addresses
function head(source) { return 'urtzi://' + escapeDoc(source.doc) + '@' + String(source.version || '').slice(0, 16); }
// A range of the reading text. Plain-text files get lines too.
function addressOf(source, plain, start, end) {
  const check = short(plain.slice(start, end));
  if (isLines(source)) { const l = linesOf(plain, start, end); return head(source) + '/lines/' + l.first + '-' + l.last + ':' + start + '-' + end + '~' + check; }
  return head(source) + '/text/' + start + '-' + end + '~' + check;
}
function cellAddress(source, sheet, ref, value) {
  return head(source) + '/cell/' + escapePart(sheet) + '!' + ref + '~' + short(String(value));
}
function isLines(source) { return source && source.type === 'txt' && !source.kind; }
// 1-based line numbers of a range, counted by the source's own line breaks.
function linesOf(plain, start, end) {
  let first = 1;
  for (let i = plain.indexOf('\n'); i >= 0 && i < start; i = plain.indexOf('\n', i + 1)) first++;
  let last = first;
  const stop = Math.max(start, end - 1);
  for (let i = plain.indexOf('\n', start); i >= 0 && i < stop; i = plain.indexOf('\n', i + 1)) last++;
  return { first, last };
}

// ---------------------------------------------------------------- reading addresses
function parseAddress(text) {
  const s = String(text).trim();
  let m = V2.exec(s);
  if (m) {
    const a = { form: 2, doc: m[1] === '-' ? null : m[1].split('/').map(unescapePart).join('/'), version: m[2], kind: m[3], check: m[5] };
    const loc = m[4];
    if (a.kind === 'cell') {
      const c = CELL.exec(loc);
      if (!c) throw usage('a cell address needs <sheet>!<cell>, like 매출현황!C8');
      Object.assign(a, { sheet: unescapePart(c[1]), ref: c[2] + c[3], col: colIndex(c[2]), row: Number(c[3]) - 1 });
    } else if (a.kind === 'lines') {
      const l = /^(\d+)-(\d+):(\d+)-(\d+)$/.exec(loc);
      if (!l) throw usage('a lines address needs <first>-<last>:<start>-<end>, like 12-14:120-158');
      Object.assign(a, { firstLine: Number(l[1]), lastLine: Number(l[2]), start: Number(l[3]), end: Number(l[4]) });
    } else {
      const t = /^(\d+)-(\d+)$/.exec(loc);
      if (!t) throw usage('a text address needs <start>-<end>, like 120-158');
      Object.assign(a, { start: Number(t[1]), end: Number(t[2]) });
    }
    if (a.start != null && !(Number.isSafeInteger(a.start) && Number.isSafeInteger(a.end) && a.start <= a.end)) throw usage('address range must be start <= end');
    return a;
  }
  m = LEGACY.exec(s);
  if (m) {
    const start = Number(m[2]), end = Number(m[3]);
    if (!(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end)) throw usage('address range must be start <= end');
    return { form: 1, doc: null, fileHash: m[1], kind: 'text', start, end, check: m[4] || null };
  }
  throw usage('not an urtzi:// address; it looks like urtzi://<file>@<version>/<cell|lines|text>/<place>~<check>');
}
function colIndex(letters) { let n = 0; for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
function colName(i) { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; }

// ---------------------------------------------------------------- resolving
// r: a rendered document ({ out: { source, provenance }, plain, lines, src }).
// Returns { status, review, ... }:
//   exact     same version, the place holds what was cited          review "ok"
//   changed   the document changed since the citation               review "recheck"
//             (text: candidates with context; cell: what the cell shows now)
//   missing   the place is not in this document (sheet, cell or range)   review "recheck"
//   mismatch  same version but the place holds something else
//             (the address was copied wrong, or the reader changed)       review "recheck"
function resolve(r, address, quote) {
  const E = require('../engine/urtzi-engine.js');
  const a = parseAddress(address);
  const out = r.out, src = out.source;
  const base = { schema: V.RESOLVE_SCHEMA, engine: E.version, cli: V.VERSION, requested: String(address).trim(), kind: a.kind,
    document: a.doc || src.doc || null, source: src, provenance: out.provenance };
  if (a.kind === 'cell') return resolveCell(r, a, base);
  return resolveText(r, a, base, quote);
}

function verdict(status) { return status === 'exact' ? 'ok' : 'recheck'; }
function done(base, status, extra) { return Object.assign(base, { status, review: verdict(status) }, extra || {}); }

function resolveText(r, a, base, quote) {
  const plain = r.plain, src = r.out.source;
  const same = a.form === 2 ? a.version === String(src.version || '').slice(0, 16) : a.fileHash === String(src.sha256 || '').slice(0, 16);
  base.version = { cited: a.form === 2 ? a.version : null, now: String(src.version || '').slice(0, 16) };
  if (a.kind === 'lines') base.where = a.firstLine === a.lastLine ? a.firstLine + '줄' : a.firstLine + '–' + a.lastLine + '줄';
  const inRange = a.end <= plain.length;
  const holds = inRange && (a.check == null || short(plain.slice(a.start, a.end)) === a.check);
  if (same) {
    if (!inRange) return done(base, 'missing', { reason: 'the range is past the end of the document' });
    if (a.kind === 'lines') {
      const lines = linesOf(plain, a.start, a.end);
      if (a.firstLine !== lines.first || a.lastLine !== lines.last)
        return done(base, 'mismatch', { reason: 'the cited line numbers do not match the offsets' });
    }
    if (!holds) return done(base, 'mismatch', { reason: 'the place holds other text; the address may have been copied wrong' });
    return done(base, 'exact', place(r, a.start, a.end));
  }
  // Changed: never reuse the old place silently. Look for the cited text and show where
  // it is now, with its surroundings, for a person to confirm.
  const found = [], len = quote ? quote.length : a.end - a.start;
  if (quote && (quote.length !== a.end - a.start || (a.check && short(quote) !== a.check)))
    return done(base, 'changed', { candidates: [], reason: 'the supplied quote does not match the cited range' });
  if (!quote && a.check && len > 0 && (plain.length - len + 1) * len > RELOCATE_BUDGET)
    return done(base, 'changed', { candidates: [], reason: 'candidate search exceeds the work limit; supply the original quote' });
  if (quote) {
    for (let i = plain.indexOf(quote); i >= 0 && found.length < MAX_CANDIDATES + 1; i = plain.indexOf(quote, i + 1)) found.push(i);
  } else if (a.check && len > 0 && (plain.length - len + 1) * len <= RELOCATE_BUDGET) {
    for (let i = 0; i + len <= plain.length && found.length < MAX_CANDIDATES + 1; i++) if (short(plain.slice(i, i + len)) === a.check) found.push(i);
  }
  const extra = { reason: 'the document changed after it was cited; confirm the place again before using it',
    candidates: found.slice(0, MAX_CANDIDATES).map((i) => place(r, i, i + len)) };
  if (found.length > MAX_CANDIDATES) extra.moreCandidates = true;
  if (!found.length) extra.note = quote || a.check ? 'the cited text was not found in the document now' : 'the address has no check, so the cited text cannot be looked for';
  return done(base, 'changed', extra);
}

// A text place with its line numbers (plain text), screen box and what comes before and after.
function place(r, s, e) {
  const plain = r.plain, src = r.out.source;
  const o = { start: s, end: e, text: plain.slice(s, e), address: addressOf(src, plain, s, e) };
  if (isLines(src)) { const l = linesOf(plain, s, e); o.lines = { first: l.first, last: l.last }; o.where = l.first === l.last ? l.first + '줄' : l.first + '–' + l.last + '줄'; }
  const line = r.lines ? r.lines.find((x) => s >= x.start && s < x.end) : null;
  o.at = line ? { x: line.x, y: line.y, w: line.w, h: line.h } : null;
  o.context = contextOf(plain, s, e, isLines(src));
  return o;
}
function contextOf(plain, s, e, byLine) {
  if (byLine) {
    // The whole line(s) holding the range, and the line before and after.
    const ls = s > 0 ? plain.lastIndexOf('\n', s - 1) : -1;
    const lineStart = ls + 1;
    let le = plain.indexOf('\n', Math.max(s, e - 1));
    if (le < 0) le = plain.length;
    const prevStart = ls > 0 ? plain.lastIndexOf('\n', ls - 1) + 1 : 0;
    const nextEnd = le < plain.length ? (plain.indexOf('\n', le + 1) >= 0 ? plain.indexOf('\n', le + 1) : plain.length) : -1;
    return { line: plain.slice(lineStart, le), before: ls >= 0 ? plain.slice(prevStart, ls) : '', after: nextEnd >= 0 ? plain.slice(le + 1, nextEnd) : '' };
  }
  const tidy = (t) => t.replace(/\s+/g, ' ').trim();
  let b = plain.slice(Math.max(0, s - 120), s), f = plain.slice(e, e + 120);
  const cut = Math.max(b.lastIndexOf('\n'), b.search(/[.!?。][^.!?。]*$/));
  if (cut > 0 && cut < b.length - 1) b = b.slice(cut + 1);
  const stop = f.search(/[.!?。\n]/);
  if (stop >= 0) f = f.slice(0, stop + 1);
  return { before: tidy(b), after: tidy(f) };
}

function resolveCell(r, a, base) {
  const src = r.src || {};
  base.version = { cited: a.version, now: String(r.out.source.version || '').slice(0, 16) };
  base.cell = { sheet: a.sheet, ref: a.ref };
  base.where = a.sheet + ' › ' + a.ref;
  if (!src.book) return done(base, 'missing', { reason: 'this document is not a workbook, so it has no cells' });
  const sheet = src.book.sheets.find((s) => s.name === a.sheet);
  const value = sheet ? cellText(sheet, a.row, a.col) : null;
  if (a.version !== base.version.now) {
    const extra = { reason: sheet ? 'the workbook changed after it was cited; rows or columns may have moved, so confirm the cell again'
      : 'the sheet "' + a.sheet + '" is not in the workbook now (renamed or removed); confirm the cell again' };
    if (sheet) extra.now = { value, note: 'what ' + a.ref + ' shows now; it may be a different item' };
    return done(base, 'changed', extra);
  }
  if (!sheet) return done(base, 'missing', { reason: 'no sheet "' + a.sheet + '"' });
  if (short(value) !== a.check) return done(base, 'mismatch', { value, reason: 'the cell holds something else; the address may have been copied wrong' });
  return done(base, 'exact', { value, text: value, address: cellAddress(r.out.source, a.sheet, a.ref, value) });
}
function cellText(sheet, row, col) { const line = sheet.rows[row]; return line && line[col] != null ? String(line[col]) : ''; }

module.exports = { sha256, addressOf, cellAddress, parseAddress, resolve, linesOf, colIndex, colName, escapeDoc, KINDS, LEGACY, V2 };
