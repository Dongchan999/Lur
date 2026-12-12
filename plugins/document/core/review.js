// Checking every address an answer rests on, in one go (docs/ADDRESS.md).
//   review(evidence, open) -> { schema: 'urtzi.review/1', status: confirmed | recheck, counts, items, summary }
// evidence: [{ address, role?, quote? }]; open(parsedAddress) -> a rendered document (core/layout.js render),
// opened once per document by the caller. Errors the caller marks (toolError, usage) become
// items to recheck; anything else is a bug and is thrown.
'use strict';
const { resolve, parseAddress } = require('./address.js');

function review(evidence, open) {
  const items = evidence.map((ev) => {
    let r;
    try { r = resolve(open(parseAddress(ev.address)), ev.address, ev.quote); } catch (e) {
      if (!e.toolError && !e.usage) throw e;
      return { role: ev.role || null, address: ev.address, status: e.blocked ? 'blocked' : 'unreadable', review: 'recheck', reason: e.message };
    }
    const o = { role: ev.role || null, address: ev.address, status: r.status, review: r.review, document: r.document };
    if (r.where) o.where = r.where;
    if (r.value != null) o.value = r.value;
    else if (r.text != null) o.text = r.text;
    for (const k of ['context', 'reason', 'now', 'candidates', 'note']) if (r[k] != null) o[k] = r[k];
    return o;
  });
  const recheck = items.filter((i) => i.review !== 'ok').length;
  return { schema: 'urtzi.review/1', status: recheck ? 'recheck' : 'confirmed',
    counts: { addresses: items.length, ok: items.length - recheck, recheck }, items, summary: items.map(line) };
}

// One line per address, for the person: role, what it shows, where, and the verdict.
function line(i) {
  const shown = i.value != null ? i.value : i.text != null ? '"' + (i.text.length > 60 ? i.text.slice(0, 57) + '…' : i.text) + '"' : '';
  return (i.role ? i.role + ': ' : '') + shown + ' — ' + (i.document || '?') + (i.where ? ' › ' + i.where : '') +
    ' [' + (i.review === 'ok' ? 'ok' : 'recheck: ' + i.status) + ']';
}

module.exports = { review, line };
