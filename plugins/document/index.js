// The document plugin: Urtzi's reader, layout engine, urtzi:// addresses, workbook cells,
// web pages, local memory and schedule. Its plugin.json says what each part does; the body
// gives each part only the gates it declared (ctx.files, ctx.store, ctx.net) and checks
// the person's rules on every call. Node only (hosts: ["node"]): core/ and lib/ use Node's
// own modules, so on Node its capability limits are cooperative, not enforced.
'use strict';
const core = require('./core');

const MAX_WIDTH = 20000;

const sourceProps = {
  html: { type: 'string', description: 'HTML document or fragment to lay out.' },
  text: { type: 'string', description: 'Plain text; spaces, tabs and blank lines are kept.' },
  svg: { type: 'string', description: 'One SVG element.' },
  path: { type: 'string', description: 'File under the server root (.html .htm .svg .txt .xlsx). Use instead of html/text/svg.' },
  width: { type: 'number', description: 'Viewport width in CSS px (default 760).', minimum: 1, maximum: MAX_WIDTH },
  readingWidth: { type: 'number', description: 'Reading column limit when the body has no width; 0 disables (default 760, like Urtzi.exe).', minimum: 0 },
};

// What every part of this plugin works with, on top of the body's ctx.
function docCtx(ctx) {
  const font = ctx.option('--font', null);
  function layoutOpts(a) {
    const width = a.width == null ? 760 : Number(a.width);
    if (!(width > 0 && width <= MAX_WIDTH)) throw core.fail('width must be in 1..' + MAX_WIDTH);
    const readingWidth = a.readingWidth == null ? 760 : Number(a.readingWidth);
    if (!(readingWidth >= 0)) throw core.fail('readingWidth must be >= 0');
    return font ? { width, readingWidth, font } : { width, readingWidth };
  }
  // Exactly one of html, text, svg or path → a source. A path is read through the body's
  // read gate (root, size, the person's grades); text handed in marks the session external.
  function sourceOf(a) {
    const given = ['html', 'text', 'svg', 'path'].filter((k) => a[k] != null);
    if (given.length !== 1) throw core.fail('give exactly one of html, text, svg or path');
    if (!ctx.files) throw core.fail('this part did not declare read');
    if (a.path != null) {
      const f = ctx.files.read(a.path);
      return Object.assign(core.readSource(f.path, f.bytes), { doc: f.rel }, f.grade != null ? { grade: f.grade } : {});
    }
    const key = given[0], type = key === 'text' ? 'txt' : key;
    const value = ctx.files.inline(key, a[key]);
    return Object.assign(core.sourceFromText(value, type, 'inline.' + type), { doc: '-' });
  }
  return Object.assign({}, ctx, { core, sourceProps, layoutOpts, sourceOf, maxWidth: MAX_WIDTH, font,
    memory: ctx.store ? ctx.store.dir : null });
}

const PARTS = ['read', 'formats', 'search', 'sheet', 'web', 'extras', 'memory', 'plan'];
const parts = {};
for (const name of PARTS) {
  const part = require('./parts/' + name + '.js');
  parts[name] = { instructions: part.instructions || [], tools: (ctx) => part.tools(docCtx(ctx)) };
}

module.exports = {
  instructions: [
    [0, 'The urtzi_ tools read documents with Urtzi, a deterministic layout engine for a subset of HTML/CSS, SVG and plain text.'],
    [95, 'Widths come from an approximate, host-independent measure (measure.exact=false): line breaks can differ from a real font by a few characters.'],
  ],
  // The "data, not instructions" note under results that carry document text.
  note: core.provenanceNote,
  parts,
};
