#!/usr/bin/env node
// Is the body plain ES2017? The Windows host runs the body on Chakra (Edge's engine, about
// ES2017), so syntax and built-ins added in ES2018 or later must not appear there.
//
//   node scripts/es2017.js [files or folders…]     default: the body (host-independent parts)
//   exit 0 when clean, 1 with a list of findings
//
// A small tokenizer (strings, template literals, comments and regular expressions are
// told apart from code), then checks on the tokens. No packages. It is a check, not a
// parser: it finds the ES2018+ features listed below, it does not prove a file parses.
//   syntax:     ?.  ??  ??= ||= &&=  object spread/rest {...x}  catch {  for await
//               async function*  numeric separators 1_000  BigInt literals 10n
//               class fields (x = 1 / #private / static {})  import.meta  import()
//   regexps:    lookbehind (?<= (?<!   named groups (?<name>   \p{…}   flags s, d, v
//   built-ins:  .flat( .flatMap( Object.fromEntries .trimStart( .trimEnd( .matchAll(
//               .replaceAll( Promise.allSettled Promise.any .at( globalThis .finally(
//               Object.hasOwn BigInt( structuredClone WeakRef FinalizationRegistry
//   host:       process Buffer setTimeout setInterval setImmediate URL TextDecoder
//               TextEncoder AbortController fetch console, and require() of anything
//               that is not a relative path: the body gets these from its host object.
//               (policy/net.js may use URL, TextDecoder: it runs only when host.net exists.)
'use strict';
const fs = require('fs');
const path = require('path');

const HERE = path.join(__dirname, '..');
const BODY = ['kernel', 'policy', 'boot', 'host/path.js', 'host/windows/bootstrap.js', 'plugins/folder', 'plugins/chimera/index.js', 'plugins/chimera/hearts'];
const HOST_OK = { 'policy/net.js': ['URL', 'TextDecoder'] };
const HOST_GLOBALS = ['process', 'Buffer', 'setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'URL', 'TextDecoder', 'TextEncoder', 'AbortController', 'fetch', 'console', 'queueMicrotask'];
const BUILTINS = [
  [/^(flat|flatMap|trimStart|trimEnd|matchAll|replaceAll|at|finally)$/, 'method', (prev) => prev === '.'],
];
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const GLOBAL_NAMES = { globalThis: 'globalThis (ES2020)', structuredClone: 'structuredClone (host API)', WeakRef: 'WeakRef (ES2021)', FinalizationRegistry: 'FinalizationRegistry (ES2021)', BigInt: 'BigInt (ES2020)' };
const STATIC_CALLS = { 'Object.fromEntries': 'ES2019', 'Object.hasOwn': 'ES2022', 'Promise.allSettled': 'ES2020', 'Promise.any': 'ES2021' };
const KEYWORDS_BEFORE_REGEX = /^(return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/;

// Tokens: { t: 'name'|'num'|'str'|'tpl'|'re'|'punct', v, line }
function tokenize(src) {
  const out = [];
  let i = 0, line = 1;
  const braces = [];   // for template literal ${ … } nesting: 'tpl' or '{'
  const last = () => { for (let k = out.length - 1; k >= 0; k--) return out[k]; return null; };
  function regexAllowed() {
    const p = last();
    if (!p) return true;
    if (p.t === 'num' || p.t === 'str' || p.t === 'tpl' || p.t === 're') return false;
    if (p.t === 'name') return KEYWORDS_BEFORE_REGEX.test(p.v);
    return !/^[)\]}]$/.test(p.v) || p.v === '}' && p.block;
  }
  function readTemplate() {
    // at a ` or after a } closing ${
    let s = '';
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { s += src.slice(i, i + 2); i += 2; continue; }
      if (c === '\n') line++;
      if (c === '`') { i++; out.push({ t: 'tpl', v: s, line }); return; }
      if (c === '$' && src[i + 1] === '{') { i += 2; out.push({ t: 'tpl', v: s, line }); braces.push('tpl'); return; }
      s += c; i++;
    }
  }
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const body = src.slice(i, e < 0 ? src.length : e + 2); line += (body.match(/\n/g) || []).length; i = e < 0 ? src.length : e + 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') { s += src.slice(j, j + 2); j += 2; continue; } s += src[j++]; }
      out.push({ t: 'str', v: s, line }); i = j + 1; continue;
    }
    if (c === '`') { i++; readTemplate(); continue; }
    if (c === '/' && regexAllowed()) {
      let j = i + 1, cls = false;
      while (j < src.length) {
        const d = src[j];
        if (d === '\\') { j += 2; continue; }
        if (d === '\n') break;
        if (d === '[') cls = true; else if (d === ']') cls = false; else if (d === '/' && !cls) break;
        j++;
      }
      const body = src.slice(i + 1, j);
      let k = j + 1; while (k < src.length && /[a-z]/i.test(src[k])) k++;
      out.push({ t: 're', v: body, flags: src.slice(j + 1, k), line }); i = k; continue;
    }
    if (/[A-Za-z_$#\u0080-￿]/.test(c)) {
      let j = i + 1; while (j < src.length && /[\w$\u0080-￿]/.test(src[j])) j++;
      out.push({ t: 'name', v: src.slice(i, j), line }); i = j; continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1]))) {
      let j = i + 1; while (j < src.length && /[\w.]/.test(src[j])) { if ((src[j] === 'e' || src[j] === 'E') && /[+-]/.test(src[j + 1]) && !/^0[xX]/.test(src.slice(i, j))) j++; j++; }
      out.push({ t: 'num', v: src.slice(i, j), line }); i = j; continue;
    }
    const three = src.slice(i, i + 3), two = src.slice(i, i + 2);
    if (['...', '??=', '||=', '&&=', '===', '!==', '**=', '>>>', '<<=', '>>='].indexOf(three) >= 0) { out.push({ t: 'punct', v: three, line }); i += 3; continue; }
    if (['?.', '??', '=>', '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'].indexOf(two) >= 0) {
      if (two === '?.' && /[0-9]/.test(src[i + 2])) { out.push({ t: 'punct', v: '?', line }); i++; continue; }
      out.push({ t: 'punct', v: two, line }); i += 2; continue;
    }
    if (c === '{') { braces.push('{'); out.push({ t: 'punct', v: c, line }); i++; continue; }
    if (c === '}') {
      const kind = braces.pop();
      if (kind === 'tpl') { i++; readTemplate(); continue; }
      out.push({ t: 'punct', v: c, line, block: true }); i++; continue;
    }
    out.push({ t: 'punct', v: c, line }); i++;
  }
  return out;
}

function check(src, rel) {
  const found = [];
  const say = (line, what) => found.push(rel + ':' + line + ': ' + what);
  const toks = tokenize(src);
  const stack = [];          // open brackets: '(', '[', '{' or 'class'
  let classNext = false;     // the next { opens a class body
  for (let n = 0; n < toks.length; n++) {
    const k = toks[n], prev = toks[n - 1] || {}, next = toks[n + 1] || {};
    if (k.t === 'punct') {
      if (k.v === '?.') say(k.line, 'optional chaining ?. (ES2020)');
      if (k.v === '??' || k.v === '??=') say(k.line, 'nullish ' + k.v + ' (ES2020+)');
      if (k.v === '||=' || k.v === '&&=') say(k.line, 'logical assignment ' + k.v + ' (ES2021)');
      if (k.v === '...' && stack[stack.length - 1] === '{') say(k.line, 'object spread/rest {...} (ES2018)');
      if (k.v === '{') {
        stack.push(classNext ? 'class' : '{'); classNext = false;
        if (prev.v === 'catch') say(k.line, 'catch without a binding (ES2019)');
      }
      if (k.v === '(' || k.v === '[') stack.push(k.v);
      if (k.v === ')' || k.v === ']' || k.v === '}') stack.pop();
      if (k.v === '*' && prev.v === 'function' && (toks[n - 2] || {}).v === 'async') say(k.line, 'async generator (ES2018)');
      // Class body members: name = …  or  name ;  is a field (ES2022); static { … } a block.
      if (stack[stack.length - 1] === 'class' && (k.v === '{' || k.v === ';' || k.v === '}')) {
        let m = n + 1;
        if ((toks[m] || {}).v === 'static') { if ((toks[m + 1] || {}).v === '{') say(toks[m].line, 'class static block (ES2022)'); m++; }
        const a = toks[m] || {}, b = toks[m + 1] || {};
        if (a.t === 'name' && (b.v === '=' || b.v === ';')) say(a.line, 'class field ' + a.v + ' (ES2022)');
      }
      continue;
    }
    if (k.t === 'name') {
      if (k.v === 'class') classNext = true;
      if (k.v[0] === '#') say(k.line, 'private name ' + k.v + ' (ES2022)');
      if (k.v === 'await' && prev.v === 'for') say(k.line, 'for await (ES2018)');
      if (k.v === 'import' && (next.v === '.' || next.v === '(')) say(k.line, 'import' + next.v + ' (ES2020)');
      if (own(GLOBAL_NAMES, k.v) && prev.v !== '.') say(k.line, GLOBAL_NAMES[k.v]);
      for (const b of BUILTINS) if (b[0].test(k.v) && b[2](prev.v) && next.v === '(') say(k.line, '.' + k.v + '() (ES2019+)');
      if (prev.v === '.' && own(STATIC_CALLS, (toks[n - 2] || {}).v + '.' + k.v)) say(k.line, toks[n - 2].v + '.' + k.v + ' (' + STATIC_CALLS[toks[n - 2].v + '.' + k.v] + ')');
      if (HOST_GLOBALS.indexOf(k.v) >= 0 && prev.v !== '.' && next.v !== ':' && !(HOST_OK[rel] || []).includes(k.v)) say(k.line, k.v + ' is a host global; take it from the host object');
      if (k.v === 'require' && next.v === '(' && toks[n + 2] && toks[n + 2].t === 'str' && !/^\.\.?\//.test(toks[n + 2].v)) say(k.line, "require('" + toks[n + 2].v + "'): the body requires only its own files");
      continue;
    }
    if (k.t === 'num') {
      if (/_/.test(k.v)) say(k.line, 'numeric separator ' + k.v + ' (ES2021)');
      if (/^[0-9][0-9a-fA-FxXoObB]*n$/.test(k.v)) say(k.line, 'BigInt literal ' + k.v + ' (ES2020)');
      continue;
    }
    if (k.t === 're') {
      if (/\(\?<[=!]/.test(k.v)) say(k.line, 'regexp lookbehind (ES2018)');
      if (/\(\?<[A-Za-z_$]/.test(k.v)) say(k.line, 'regexp named group (ES2018)');
      if (/\\[pP]\{/.test(k.v)) say(k.line, 'regexp \\p{…} (ES2018)');
      if (/[sdv]/.test(k.flags)) say(k.line, 'regexp flag ' + k.flags.replace(/[^sdv]/g, '') + ' (ES2018+)');
    }
  }
  return found;
}

function files(list) {
  const out = [];
  const walk = (p) => {
    let st; try { st = fs.statSync(p); } catch (_) { return; }
    if (st.isDirectory()) { for (const n of fs.readdirSync(p).sort()) if (!/^(\.|node_modules$|test$)/.test(n)) walk(path.join(p, n)); }
    else if (/\.js$/.test(p)) out.push(p);
  };
  for (const p of list) walk(p);
  return out;
}

function run(list) {
  const findings = [];
  const all = files(list);
  for (const f of all) findings.push.apply(findings, check(fs.readFileSync(f, 'utf8'), path.relative(HERE, f).split(path.sep).join('/')));
  return { files: all.length, findings };
}

module.exports = { tokenize, check, run, BODY };

if (require.main === module) {
  const args = process.argv.slice(2);
  const r = run(args.length ? args.map((a) => path.resolve(a)) : BODY.map((b) => path.join(HERE, b)));
  for (const f of r.findings) process.stdout.write(f + '\n');
  process.stdout.write(r.files + ' files, ' + r.findings.length + ' findings' + (r.findings.length ? '' : ': plain ES2017') + '\n');
  process.exitCode = r.findings.length ? 1 : 0;
}
