// Urtzi browser extras: balanced card boards and two-line subtitles. Declares nothing:
// these tools read no file, write nothing and never go out.
'use strict';
const E = require('../engine/urtzi-engine.js');

module.exports = {
  instructions: [[90, 'Use urtzi_board to place cards (id, w, h, kin) as a balanced board; urtzi_subtitle to split one line of dialogue into two balanced lines.']],
  tools(ctx) {
    const { core, maxWidth } = ctx;
    return [
      {
        name: 'urtzi_board',
        title: 'Place cards on a board',
        description: 'Balanced card placement (schema urtzi.board/1). Cards need a unique string id and w, h in px; kin groups attract, likes/avoids list kins to approach or keep away from. Pass the previous items back as options.previous with options.inertia to limit movement; options.pins fixes {id:{x,y}}.',
        inputSchema: { type: 'object', required: ['cards'], properties: {
          cards: { type: 'array', maxItems: 2000, items: { type: 'object', required: ['id', 'w', 'h'], properties: {
            id: { type: 'string' }, w: { type: 'number', exclusiveMinimum: 0 }, h: { type: 'number', exclusiveMinimum: 0 },
            kin: { type: 'string' }, likes: { type: 'array', items: { type: 'string' } }, avoids: { type: 'array', items: { type: 'string' } } } } },
          width: { type: 'number', minimum: 1, maximum: maxWidth, description: 'Board width (default 900).' },
          options: { type: 'object', properties: {
            previous: { type: 'array' }, pins: { type: 'object' },
            inertia: { type: 'number', minimum: 0 }, gap: { type: 'number', minimum: 0 }, pull: { type: 'number', minimum: 0 } } },
          explain: { type: 'boolean', description: 'Add per-card cost breakdown.' },
        }, additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) {
          const width = a.width == null ? 900 : Number(a.width);
          return core.boardFrom({ cards: a.cards, options: a.options || {} }, { width, explain: !!a.explain });
        },
      },
      {
        name: 'urtzi_subtitle',
        title: 'Balance a subtitle',
        description: 'Keep a short line as is, or split a long line of dialogue into at most two lines of similar width, avoiding breaks before Korean particles and inside phrases. Returns lines and whether they fit the width.',
        inputSchema: { type: 'object', required: ['text', 'width'], properties: {
          text: { type: 'string', maxLength: 2000 },
          width: { type: 'number', exclusiveMinimum: 0, maximum: maxWidth, description: 'Line width in px.' },
          fontSize: { type: 'number', exclusiveMinimum: 0, description: 'Font size in px for the approximate measure (default 22).' },
          twoLines: { type: 'boolean', description: 'Always split into two lines, even when one line fits (default false).' },
        }, additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) {
          const width = Number(a.width), size = a.fontSize == null ? 22 : Number(a.fontSize);
          const m = core.approxMeasure(), font = '400 ' + size + 'px sans-serif';
          const measure = (s) => m(font, s);
          measure.clusters = m.clusters;
          const r = E.balanceSubtitle(a.text, width, measure, { twoLines: !!a.twoLines });
          return { schema: 'urtzi.subtitle/1', engine: E.version, measure: { kind: 'approx', exact: false, fontSize: size },
            width, lines: r.lines, fits: r.fits, widths: r.lines.map((l) => Math.round(measure(l) * 100) / 100) };
        },
      },
    ];
  },
};
