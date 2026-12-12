// A fetched web page as a document (from Urtzi). Fetching is not done here: the body's
// net gate (policy/net.js) fetches, with every guard (http/https only, no private
// addresses, a web.fetch lease per site, size and time limits, never after sensitive
// material). This file only turns the page it returns into a source the engine lays out.
// The text is data from the web: results carry provenance origin "web".
'use strict';
const crypto = require('crypto');
const shared = require('../engine/web-page.js');

// Prepare fetched HTML for the engine (engine/web-page.js, shared with the app).
function prepare(page, scope) {
  if (page.type === 'txt') return { html: null, text: page.text, scope: 'page', title: null, embedded: [] };
  return shared.prepare(page.text, scope, (href) => new URL(href, page.url).href);
}

// A source like core/source.js readSource, from a fetched page. The hash is over the bytes
// the site sent, so an urtzi:// address made from it names that exact response.
function sourceFromPage(page, scope) {
  const p = prepare(page, scope || 'auto');
  const text = p.html != null ? p.html : p.text;
  return { file: page.url, name: page.url, type: p.html != null ? 'html' : 'txt', bytes: page.bytes.length,
    sha256: crypto.createHash('sha256').update(page.bytes).digest('hex'), version: require('../core/source.js').textVersion(text), doc: '-', text, origin: 'web',
    web: { url: page.url, fetched: page.fetched, charset: page.charset, scope: p.scope, title: p.title, embedded: p.embedded, shell: p.shell && p.shell.shell ? p.shell : undefined } };
}
// What a reader (and an AI) should be told about a script-drawn page.
function notice(web) { return shared.notice(web); }

module.exports = { sourceFromPage, notice, prepare };
