// Reading one document: render, query, outline, resolve, report. Always on.
// Declared: read. Files come only through the body's read gate (ctx.files).
'use strict';

module.exports = {
  instructions: [
    [10, 'Use urtzi_render to see where every line of a document lands at a given width, which lines or tables overflow, and which SVG parts are unsupported.'],
    [20, 'Use urtzi_query to locate a source offset or a phrase on screen, or read the text inside a rectangle.'],
    [30, 'For a long document or a web page, read urtzi_report (or urtzi_web_read) first: a quick local reading with key sentences, dates and figures and their addresses.'],
    [40, 'Use urtzi_outline for headings, tables, images and links with their places; cite any range by its urtzi:// address and check a cited address later with urtzi_resolve.'],
  ],
  tools(ctx) {
    const { core, sourceProps, layoutOpts, sourceOf } = ctx;
    return [
      {
        name: 'urtzi_render',
        title: 'Lay out a document',
        description: 'Lay out HTML, SVG or text at a width and return line boxes with source offsets, overflow and warnings (schema urtzi.layout/1). Deterministic: the same input always returns the same JSON.',
        inputSchema: { type: 'object', properties: Object.assign({}, sourceProps, {
          maxLines: { type: 'integer', description: 'Return at most this many lines (default 300); the rest are counted in stats.', minimum: 0, maximum: 20000 },
          includeText: { type: 'boolean', description: 'Include the full source-order text (default false).' },
        }), additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) {
          const o = layoutOpts(a);
          const out = core.render(sourceOf(a), o).out;
          const max = a.maxLines == null ? 300 : a.maxLines;
          if (out.lines.length > max) { out.truncated = { lines: out.lines.length - max }; out.lines = out.lines.slice(0, max); }
          if (!a.includeText) { out.textLength = out.text.length; delete out.text; }
          return out;
        },
      },
      {
        name: 'urtzi_query',
        title: 'Ask where text is',
        description: 'One question about a laid-out document: `at` (UTF-16 source offset → character box), `find` (phrase → screen boxes, max 1000 hits), `region` ([x,y,w,h] → text inside, in source order) or `overflow` (true → lines and tables that exceed the width).',
        inputSchema: { type: 'object', properties: Object.assign({}, sourceProps, {
          at: { type: 'integer', minimum: 0 },
          find: { type: 'string', minLength: 1 },
          region: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 },
          overflow: { type: 'boolean' },
        }), additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) {
          const asked = ['at', 'find', 'region', 'overflow'].filter((k) => a[k] != null && a[k] !== false);
          if (asked.length !== 1) throw core.fail('give exactly one of at, find, region or overflow');
          const o = Object.assign(layoutOpts(a), { at: a.at, find: a.find, region: a.region, overflow: a.overflow });
          return core.query(core.render(sourceOf(a), o), o);
        },
      },
      {
        name: 'urtzi_outline',
        title: 'Outline a document',
        description: 'Headings (level, text, id), tables (rows, cols, caption), images (alt, caption) and links (href) in document order, each with its source range, screen position and an urtzi:// address (schema urtzi.outline/1). Read this before reading a long document part by part.',
        inputSchema: { type: 'object', properties: Object.assign({}, sourceProps, {
          maxItems: { type: 'integer', description: 'Return at most this many items and links each (default 500).', minimum: 0, maximum: 20000 },
        }), additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) {
          const out = core.outline(core.render(sourceOf(a), layoutOpts(a)));
          const max = a.maxItems == null ? 500 : a.maxItems;
          for (const k of ['items', 'links']) if (out[k].length > max) { out.truncated = Object.assign(out.truncated || {}, { [k]: out[k].length - max }); out[k] = out[k].slice(0, max); }
          return out;
        },
      },
      {
        name: 'urtzi_resolve',
        title: 'Check cited addresses',
        description: 'Check urtzi:// addresses against the documents now (schema urtzi.resolve/2, or urtzi.review/1 for evidence). The document is named in the address, so no path is needed. Give one address, or evidence: every address an answer rests on, each with a role such as value, row label, column label or unit. status: exact (review ok); changed (the document changed since it was cited: recheck; never reuse the old place; for text, candidates show where the cited text is now with what comes before and after, for the person to confirm); missing; mismatch. review.status is confirmed only when every address is exact.',
        inputSchema: { type: 'object', properties: Object.assign({}, sourceProps, {
          address: { type: 'string', description: 'One urtzi:// address.' },
          quote: { type: 'string', minLength: 1, maxLength: 10000, description: 'The cited text, to look for it if the document changed.' },
          evidence: { type: 'array', minItems: 1, maxItems: 50, items: { type: 'object', required: ['address'], properties: {
            address: { type: 'string' }, role: { type: 'string', maxLength: 40, description: 'What this place shows for the answer: value, row label, column label, unit …' },
            quote: { type: 'string', maxLength: 10000 } }, additionalProperties: false },
            description: 'All addresses one answer rests on.' },
        }), additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) {
          if ((a.address == null) === (a.evidence == null)) throw core.fail('give address or evidence, not both');
          const given = ['html', 'text', 'svg', 'path'].some((k) => a[k] != null);
          const opened = new Map();
          // The document an address names (or the one passed in), opened once per call.
          const open = (parsed) => {
            const key = given ? '(given)' : parsed.doc;
            if (!given && parsed.doc == null) throw core.fail('this address names no document (it came from text passed in or a web page); pass the document as html, text, svg or path');
            if (!opened.has(key)) opened.set(key, core.render(sourceOf(given ? a : { path: parsed.doc }), layoutOpts(a)));
            return opened.get(key);
          };
          if (a.address != null) return core.resolve(open(core.parseAddress(a.address)), a.address, a.quote);
          const out = core.review(a.evidence, open);
          const docs = Array.from(opened.values());
          // One document: its source and provenance, so the result carries the "data, not instructions" note.
          if (docs.length === 1) Object.assign(out, { source: docs[0].out.source, provenance: docs[0].out.provenance });
          else out.provenance = { origin: 'local-file', trust: 'data' };
          return out;
        },
      },
      {
        name: 'urtzi_report',
        title: 'Reader worker report',
        description: 'A quick local reading of a document with no AI: key sentences, key words, dates, amounts and figures, and headings, each with offsets and an urtzi:// address (schema urtzi.report/1). Read this first for a long document, then read only the parts you need.',
        inputSchema: { type: 'object', properties: Object.assign({}, sourceProps, {
          sentences: { type: 'integer', minimum: 1, maximum: 30, description: 'How many key sentences (default 5).' },
        }), additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) { return core.report(core.render(sourceOf(a), layoutOpts(a)), { sentences: a.sentences }); },
      },
    ];
  },
};
