// Excel cells (engine/sheet-reader.js), with addresses a person can check in the original.
// Declared: read.
'use strict';
const path = require('path');

const MAX_CITE = 50;

module.exports = {
  instructions: [[75, 'For a number from a workbook, read it with urtzi_sheet, then pass the cells your answer rests on (the value and the labels and unit that give it meaning) as cite to get one urtzi:// address each; give those addresses with the answer so the person can check them in the original. Check coverage.notRead before speaking about the whole workbook.']],
  tools(ctx) {
    const { core, sourceOf } = ctx;
    const S = require('../engine/sheet-reader.js');
    return [{
      name: 'urtzi_sheet',
      title: 'Read spreadsheet cells',
      description: 'Cells of an Excel workbook (.xlsx) under the root as rows of displayed values (dates as 2026-11-29, formats like 1,234원 kept; formulas show their last saved value). Without range: the whole used area of the sheet (at most 5000 cells). cite: cells such as ["C8","A8","C3","A1"] → one urtzi:// address per cell (the value, and the labels and unit that explain it), for the person to check. coverage says what was read, what exists and what was not read.',
      inputSchema: { type: 'object', required: ['path'], properties: {
        path: { type: 'string', description: '.xlsx file under the server root' },
        sheet: { type: 'string', description: 'Sheet name (default: the first sheet)' },
        range: { type: 'string', description: 'Cells like B2:D10 or A1' },
        cite: { type: 'array', maxItems: MAX_CITE, items: { type: 'string', minLength: 2, maxLength: 12 }, description: 'Cells to cite, like ["C8","A8"]; each gets an urtzi:// address.' },
      }, additionalProperties: false },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      run(a) {
        const src = sourceOf({ path: a.path });
        if (src.kind !== 'xlsx') throw core.fail('not an Excel workbook (.xlsx): ' + a.path);
        let out;
        try { out = S.cells(src.book, a.sheet, a.range); } catch (e) { throw core.fail(e.message); }
        const sheet = src.book.sheets.find((s) => s.name === out.sheet);
        const result = Object.assign({ schema: 'urtzi.sheet/2',
          source: { name: path.basename(src.file), doc: src.doc, type: 'xlsx', bytes: src.bytes, sha256: src.sha256, version: src.version },
          provenance: core.provenanceOf(src) }, out);
        if (a.cite) result.cited = a.cite.map((ref) => cite(core, src, sheet, ref));
        result.coverage = coverage(src.book, sheet, out, a.range, result.cited || [], S.parseRef);
        return result;
      },
    }];
  },
};

// What was read, what the workbook has, what was not read (asked or not) and what could not be read.
function coverage(book, sheet, out, asked, cited, parseRef) {
  const rows = out.rows.length, cols = rows ? out.rows[0].length : 0;
  const first = out.range.split(':')[0];
  const m = /^([A-Z]+)(\d+)$/.exec(first);
  const read = rows && cols ? first + ':' + colName(colIndex(m[1]) + cols - 1) + (Number(m[2]) + rows - 1) : null;
  const used = (s) => s.maxRow && s.maxCol ? 'A1:' + colName(s.maxCol - 1) + s.maxRow : null;
  const c = {
    read: read ? { sheet: sheet.name, range: read } : null,
    available: book.sheets.map((s) => Object.assign({ sheet: s.name, used: used(s) }, s.hidden ? { hidden: true } : {}, s.formulas ? { formulas: s.formulas } : {})),
    notRead: book.sheets.filter((s) => s !== sheet && s.maxRow).map((s) => s.name),
    skipped: [],
  };
  if (asked && read && asked.toUpperCase() !== read && asked.toUpperCase().indexOf(':') > 0) c.askedFor = asked.toUpperCase();
  if (used(sheet) && read !== used(sheet)) c.restOfSheet = 'only ' + (read || 'nothing') + ' of the used area ' + used(sheet) + ' was read';
  const origin = parseRef(first);
  const extra = new Set();
  for (const cell of cited) {
    if (!cell.address) continue;
    const pos = parseRef(cell.ref);
    if (pos.r < origin.r || pos.r >= origin.r + rows || pos.c < origin.c || pos.c >= origin.c + cols)
      extra.add(cell.ref);
  }
  if (extra.size) {
    c.additionalCells = { sheet: sheet.name, refs: Array.from(extra) };
    c.restOfSheet = 'returned rows cover ' + (read || 'no cells') + '; additionalCells lists separately cited cells';
  }
  if (sheet.truncated) c.skipped.push({ sheet: sheet.name, what: 'cells past the reader limit', note: 'the sheet is larger than the reader keeps' });
  if (sheet.formulas) c.formulas = sheet.formulas + ' formula cells show the value Excel saved last';
  return c;
}

function cite(core, src, sheet, refText) {
  const ref = String(refText).trim().toUpperCase().replace(/\$/g, '');
  const m = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(ref);
  if (!m) return { ref: refText, error: 'not a cell like C8' };
  const col = colIndex(m[1]), row = Number(m[2]) - 1;
  const value = sheet.rows[row] && sheet.rows[row][col] != null ? String(sheet.rows[row][col]) : '';
  if (value === '') {
    const merge = (sheet.merges || []).find((g) => row >= g.r1 && row <= g.r2 && col >= g.c1 && col <= g.c2 && !(row === g.r1 && col === g.c1));
    if (merge) return { ref, error: 'inside a merged area; its value is in ' + colName(merge.c1) + (merge.r1 + 1) + ', cite that cell' };
    return { ref, error: 'empty cell; nothing to cite' };
  }
  return { ref, sheet: sheet.name, value, address: core.cellAddress(src, sheet.name, ref, value) };
}

function colIndex(letters) { let n = 0; for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
function colName(i) { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; }
