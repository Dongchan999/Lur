// Search a document folder: every word of the query must appear in a file's reading text.
// Used by the command line (`search`) and the MCP tool urtzi_search. HTML, TXT, SVG and
// Excel files; Word and PDF need the Windows app (its chat has the same search with them).
//
// Files are listed and read only through the body's read gate (files.list / files.read):
// root, size and the person's grades are applied there. Blocked files are counted, never
// named; sensitive files are read quietly, and a hit in one marks the session.
'use strict';
const cli = require('../core');

const KINDS = /\.(html?|txt|svg|xlsx)$/i;
const LIMITS = { files: 5000, depth: 12, bytes: 2000000, results: 50, snippets: 3, around: 60 };

// files: the read gate; cache: Map rel -> { key, plain, lower, source } (one per session).
// mark(t): marks the session (the server's ctx.mark); the CLI passes none.
function search(files, q, opts) {
  opts = opts || {};
  const words = String(q.query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) { const e = new Error('query is empty'); e.usage = true; throw e; }
  if (words.length > 20) { const e = new Error('at most 20 words'); e.usage = true; throw e; }
  const limit = q.limit == null ? 20 : Math.max(1, Math.min(LIMITS.results, q.limit | 0));
  const cache = opts.cache || new Map();
  const listed = files.list({ max: LIMITS.files, depth: LIMITS.depth, match: KINDS });
  const hits = [], skipped = { blocked: listed.blocked, large: 0, unreadable: 0 };
  let sensitive = false;
  for (const f of listed.files) {
    if (f.size > Math.min(LIMITS.bytes, files.maxBytes)) { skipped.large++; continue; }
    const key = f.size + ':' + f.mtimeMs;
    let c = cache.get(f.rel);
    if (!c || c.key !== key) {
      try {
        const got = files.read(f.rel, { quiet: true });
        const src = cli.readSource(got.path, got.bytes);
        const plain = cli.render(src, { width: 760, readingWidth: 760 }).plain;
        c = { key, plain, lower: plain.toLowerCase(), source: { doc: got.rel, version: src.version, type: src.type, kind: src.kind } };
        cache.set(f.rel, c);
      } catch (e) { if (e.blocked) skipped.blocked++; else skipped.unreadable++; continue; }
    }
    if (!words.every((w) => c.lower.includes(w))) continue;
    let count = 0;
    for (const w of words) for (let i = c.lower.indexOf(w); i >= 0; i = c.lower.indexOf(w, i + w.length)) count++;
    const snippets = [];
    for (let i = c.lower.indexOf(words[0]); i >= 0 && snippets.length < LIMITS.snippets; i = c.lower.indexOf(words[0], i + 1)) {
      const s = Math.max(0, i - LIMITS.around), e = Math.min(c.plain.length, i + words[0].length + LIMITS.around);
      if (snippets.length && s < snippets[snippets.length - 1].end) continue;
      snippets.push({ start: s, end: e, text: c.plain.slice(s, e).replace(/\s+/g, ' '), address: cli.addressOf(c.source, c.plain, i, i + words[0].length) });
    }
    if (f.grade === 'sensitive') { sensitive = true; if (opts.mark) opts.mark('sensitive'); }
    hits.push({ path: f.rel, name: f.name, grade: f.grade || undefined, matches: count, modified: new Date(f.mtimeMs).toISOString(), snippets });
  }
  hits.sort((a, b) => b.matches - a.matches || (a.path < b.path ? -1 : 1));
  return { schema: 'urtzi.search/1', query: q.query, scanned: listed.files.length + listed.blocked, truncated: listed.truncated, skipped, matched: hits.length,
    files: hits.slice(0, limit), sensitive, provenance: { origin: 'local-file', trust: 'data' } };
}

module.exports = { search, KINDS, LIMITS };
