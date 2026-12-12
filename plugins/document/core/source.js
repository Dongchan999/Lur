// Reading documents into sources the layout engine can open.
//   readSource(file, bytes?)         a file (html, svg, txt, xlsx, hwpx), kind from its bytes; the server
//                                    passes the bytes it read through the body's read gate
//   sourceFromText(text, type, name) text handed in by the caller (html, svg, txt)
// A source: { file, doc, type, bytes, sha256, version, text, origin, kind?, book?, hwpx?, skipped?, detected? }
//   sha256   of the file's bytes
//   version  16 hex, the reader's content hash (docs/ADDRESS.md): saving again without changes keeps it
//   doc      the document's name in addresses: a path relative to the root, "/" between folders
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { usage } = require('./errors.js');
const zip = require('./zip.js');
const K = require('../engine/file-kind.js');

// What a file really is, from its bytes (engine/file-kind.js); the name only decides when
// the bytes do not (a fragment of HTML in an .html file). Kinds Lur cannot read come back
// as an error with a reason a person can act on.
function kindOf(file, bytes) {
  const head = typeof bytes.head === 'function' ? bytes.head(4096) : bytes.subarray(0, 4096);
  const info = { head, ext: path.extname(file) };
  if (head[0] === 0x50 && head[1] === 0x4B) {
    try {
      const all = zip.names ? zip.names(bytes) : Object.keys(zip.parts(bytes, ''));
      info.zip = all;
      if (all.includes('mimetype')) info.mimetype = String(zip.parts(bytes, 'mimetype').mimetype || '').trim();
    } catch (_) { info.zip = []; }
  }
  if (head[0] === 0xD0 && head[1] === 0xCF) info.cfb = K.cfbNames(typeof bytes.toBytes === 'function' ? bytes.toBytes() : bytes);
  return K.detect(info);
}

function typeOf(name) {
  const ext = path.extname(name).toLowerCase();
  const type = ext === '.txt' ? 'txt' : ext === '.svg' ? 'svg' : (ext === '.html' || ext === '.htm') ? 'html' : ext === '.xlsx' ? 'xlsx' : ext === '.hwpx' ? 'hwpx' : null;
  if (!type) throw usage('unsupported input ' + (ext || name) + ' (html, htm, svg, txt, xlsx, hwpx; DOCX/PDF need the Windows host)');
  return type;
}

function sha256Hex(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
const version16 = (text) => sha256Hex(Buffer.from(String(text), 'utf8')).slice(0, 16);
// Text: the version ignores a byte order mark and Windows/Mac line endings.
function textVersion(text) { return version16('text\n' + String(text).replace(/\r\n?/g, '\n')); }
// A workbook: sheet names, visibility, every cell as displayed, and merged areas.
// Left out on purpose: the zip's own metadata (saved-at times, app version), and the order
// of the sheets, since addresses name sheets and moving a sheet changes no value.
function bookVersion(book) {
  const sheets = book.sheets.map((s) => [s.name, !!s.hidden, s.rows, s.merges || []]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return version16('xlsx\n' + JSON.stringify({ date1904: !!book.date1904, sheets }));
}
// How a file is named in addresses: relative to root, with / between folders.
function docOf(file, root) {
  const rel = path.relative(root || process.cwd(), path.resolve(file));
  return rel.split(path.sep).join('/');
}

function sourceFromBytes(bytes, type, name) {
  let text = bytes.toString('utf8');
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  return { file: name, type, bytes: bytes.length, sha256: sha256Hex(bytes), version: textVersion(text), text };
}

function readSource(file, given) {
  const bytes = given || fs.readFileSync(file);
  const k = kindOf(file, bytes);
  if (!k.readable) throw usage(path.basename(file) + ': ' + k.label + ' — ' + k.reason);
  if (k.kind === 'docx' || k.kind === 'pdf') throw usage(path.basename(file) + ': ' + k.label + ' needs the Windows app (Urtzi.exe); Lur reads html, svg, txt, xlsx and hwpx');
  const detected = k.mismatch ? { detected: { kind: k.kind, named: k.named } } : {};
  if (k.kind === 'xlsx') return Object.assign(readWorkbook(file, bytes), detected);
  if (k.kind === 'hwpx') return Object.assign(readHwpx(file, bytes), detected);
  return Object.assign(sourceFromBytes(bytes, k.kind, file), { origin: 'local-file' }, detected);
}

// A Hangul HWPX document becomes HTML (engine/hwpx-reader.js, shared with the app); the
// hash is over the file's bytes; what could not be read is listed in skipped.
function readHwpx(file, bytes) {
  const H = require('../engine/hwpx-reader.js');
  bytes = bytes || fs.readFileSync(file);
  const doc = H.read(zip.parts(bytes, ''), { title: path.basename(file) });
  return { file, type: 'html', kind: 'hwpx', bytes: bytes.length, sha256: sha256Hex(bytes), version: version16('hwpx\n' + doc.html),
    text: doc.html, hwpx: { title: doc.title, sections: doc.sections, paragraphs: doc.paragraphs, notes: doc.notes }, skipped: doc.skipped, origin: 'local-file' };
}

// An Excel workbook becomes an HTML document of tables (engine/sheet-reader.js, shared
// with the app); the hash is over the file's bytes, and the sheets are kept for cell ranges.
function readWorkbook(file, bytes) {
  const S = require('../engine/sheet-reader.js');
  bytes = bytes || fs.readFileSync(file);
  const book = S.read(zip.parts(bytes, 'xl/'));
  return { file, type: 'html', kind: 'xlsx', bytes: bytes.length, sha256: sha256Hex(bytes), version: bookVersion(book),
    text: S.toHtml(book, { title: path.basename(file) }), book, origin: 'local-file' };
}

// In-memory input: same bytes in, same JSON out.
function sourceFromText(text, type, name) {
  if (!['html', 'svg', 'txt'].includes(type)) throw usage('type must be html, svg or txt');
  return Object.assign(sourceFromBytes(Buffer.from(String(text), 'utf8'), type, name || 'inline.' + type), { origin: 'caller' });
}

module.exports = { kindOf, typeOf, readSource, readHwpx, readWorkbook, sourceFromText, docOf, textVersion, bookVersion };
