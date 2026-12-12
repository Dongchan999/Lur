// Text measuring for the layout engine.
//   approxMeasure()   approximate, deterministic widths by character class (the default)
//   fontMeasure(spec) the advance widths of a font file ("file.ttc#1" picks a face)
//   loadMeasure(module, font)  what render() uses
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { usage } = require('./errors.js');
const F = require('../engine/font-metrics.js');

function fontSize(font) {
  const m = /([\d.]+)px/.exec(font);
  return m ? Number(m[1]) : 16;
}

// Unicode letters. Windows' Chakra (Urtzi.exe --mcp) has no \p{} in regular expressions;
// there the host answers with .NET's char.IsLetter through the global isLetter(code point).
const LETTER = (() => { try { return new RegExp('\\p{L}', 'u'); } catch (_) { return null; } })();

// Approximate widths: the table lives in engine/font-metrics.js (also the fallback for
// glyphs a font file lacks). Uses only + and * on the font size, so every host that wants
// the same numbers can reproduce them; the output records measure.kind.
const charEm = F.approxEm;
function approxMeasure() {
  const cache = new Map();
  function measure(font, text) {
    const key = font + '\u0000' + text;
    let w = cache.get(key);
    if (w !== undefined) return w;
    const size = fontSize(font), bold = /(^|\s)(bold|[6-9]00)(\s|$)/.test(font) ? 1.05 : 1;
    let em = 0;
    for (const ch of text) em += charEm(ch.codePointAt(0));
    w = em * size * bold;
    cache.set(key, w);
    return w;
  }
  // Base character plus combining marks; surrogate pairs and ZWJ sequences stay whole.
  measure.clusters = (text) => text.match(/(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\uD800-\uDFFF])[̀-ͯ️]*(?:‍(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\uD800-\uDFFF])[️]?)*/g) || [];
  /* global isLetter */
  measure.isLetter = LETTER ? (ch) => LETTER.test(ch) : (ch) => isLetter(ch.codePointAt(0)) === 1;
  measure.kind = 'approx';
  return measure;
}

const fontCache = new Map();
function fontMeasure(spec) {
  const m = /^(.*?)(?:#(\d+))?$/.exec(String(spec));
  const file = path.resolve(m[1]), index = m[2] ? Number(m[2]) : 0;
  let st;
  try { st = fs.statSync(file); } catch (_) { throw usage('font file not found: ' + m[1]); }
  if (st.size > 64 * 1024 * 1024) throw usage('the font file is larger than 64 MB');
  const key = file + '#' + index + ':' + st.size + ':' + st.mtimeMs;
  if (fontCache.has(key)) return fontCache.get(key);
  const bytes = fs.readFileSync(file);
  let metrics;
  // Urtzi.exe --mcp hands back file contents as text; toBytes() reads the raw bytes there.
  try { metrics = F.parse(typeof bytes.toBytes === 'function' ? bytes.toBytes() : bytes, index); } catch (e) { throw usage(path.basename(file) + ': ' + e.message); }
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const measure = F.measure(metrics, charEm);
  const base = approxMeasure();
  measure.clusters = base.clusters; measure.isLetter = base.isLetter;
  measure.kind = 'font:' + (metrics.family + ' ' + metrics.subfamily).trim() + '@' + sha256.slice(0, 16);
  measure.font = { file: path.basename(file), family: metrics.family, subfamily: metrics.subfamily, index, faces: metrics.faces, sha256, mapped: metrics.mapped };
  measure.metrics = metrics;
  fontCache.set(key, measure);
  return measure;
}

// Characters of the text the font has no glyph for (measured by the approximate table instead).
function missingGlyphs(measure, text) {
  const seen = new Set();
  for (const ch of text) { const cp = ch.codePointAt(0); if (cp > 0x20 && !measure.covers(cp)) seen.add(cp); }
  if (!seen.size) return {};
  const list = [...seen].sort((a, b) => a - b);
  return { missing: { count: list.length, sample: list.slice(0, 20).map((cp) => String.fromCodePoint(cp)).join('') } };
}

// --measure <module.js> is a command-line option only; the server never loads code.
function loadMeasure(file, font) {
  if (font) return fontMeasure(font);
  if (!file) return approxMeasure();
  const m = require(path.resolve(file));
  const measure = typeof m === 'function' ? m : m.measure;
  if (typeof measure !== 'function') throw usage('--measure module must export measure(font, text)');
  measure.kind = measure.kind || 'module:' + path.basename(file);
  return measure;
}

module.exports = { fontSize, approxMeasure, fontMeasure, missingGlyphs, loadMeasure };
