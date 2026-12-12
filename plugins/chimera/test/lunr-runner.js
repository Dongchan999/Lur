// Runs Lunr 2.3.9's own tests (test/lunr/*_test.js, copied unchanged from the npm package
// lunr@2.3.9) against the copy in hearts/lunr.js, with no packages: a small stand-in for
// mocha's TDD interface (suite, setup, teardown, test, done callbacks, shared `this`) and
// for the parts of chai's assert those tests use. Node only (the tests read a fixture file).
//
//   node plugins/chimera/test/lunr-runner.js      prints "lunr: N passed, M failed"
//   require('./lunr-runner').run() -> Promise<{ passed, failed, failures }>
'use strict';
const fs = require('fs');
const path = require('path');

const HERE = __dirname;

// ---- chai.assert, the parts Lunr's tests use --------------------------------------------
function AssertionError(message) { const e = new Error(message); e.name = 'AssertionError'; return e; }
function show(v) { try { return JSON.stringify(v); } catch (_) { return String(v); } }
function fail(message, fallback) { throw AssertionError(message || fallback); }

function deepEq(a, b, seen) {
  if (a === b) return a !== 0 || 1 / a === 1 / b;
  if (a !== a && b !== b) return true;   // NaN
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b) &&
      !(Object.getPrototypeOf(a) === null || Object.getPrototypeOf(b) === null ||
        Object.getPrototypeOf(a) === Object.prototype || Object.getPrototypeOf(b) === Object.prototype)) return false;
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  seen = seen || [];
  for (const pair of seen) if (pair[0] === a && pair[1] === b) return true;
  seen.push([a, b]);
  const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return false;
  for (const k of ka) if (!deepEq(a[k], b[k], seen)) return false;
  return true;
}
function getPath(obj, p) {
  const parts = String(p).replace(/\[(\d+)\]/g, '.$1').split('.');
  let o = obj;
  for (const k of parts) { if (o == null || !(k in Object(o))) return { has: false }; o = o[k]; }
  return { has: true, value: o };
}
function throwsCheck(fn, expected, message) {
  let thrown = null;
  try { fn(); } catch (e) { thrown = e; }
  if (!thrown) fail(message, 'expected the function to throw');
  if (typeof expected === 'function' && !(thrown instanceof expected)) fail(message, 'expected ' + expected.name + ', got ' + thrown);
  if (expected instanceof RegExp && !expected.test(String(thrown && thrown.message))) fail(message, 'error message did not match ' + expected);
  if (typeof expected === 'string' && String(thrown && thrown.message).indexOf(expected) < 0) fail(message, 'error message did not include ' + expected);
  return thrown;
}

const assert = {
  equal(a, e, m) { if (a != e) fail(m, 'expected ' + show(a) + ' to equal ' + show(e)); },   // eslint-disable-line eqeqeq
  notEqual(a, e, m) { if (a == e) fail(m, 'expected ' + show(a) + ' to not equal ' + show(e)); },   // eslint-disable-line eqeqeq
  strictEqual(a, e, m) { if (a !== e) fail(m, 'expected ' + show(a) + ' to be ' + show(e)); },
  deepEqual(a, e, m) { if (!deepEq(a, e)) fail(m, 'expected ' + show(a) + ' to deeply equal ' + show(e)); },
  notDeepEqual(a, e, m) { if (deepEq(a, e)) fail(m, 'expected ' + show(a) + ' to not deeply equal ' + show(e)); },
  ok(v, m) { if (!v) fail(m, 'expected ' + show(v) + ' to be truthy'); },
  isOk(v, m) { if (!v) fail(m, 'expected ' + show(v) + ' to be truthy'); },
  isNotOk(v, m) { if (v) fail(m, 'expected ' + show(v) + ' to be falsy'); },
  isTrue(v, m) { if (v !== true) fail(m, 'expected ' + show(v) + ' to be true'); },
  isFalse(v, m) { if (v !== false) fail(m, 'expected ' + show(v) + ' to be false'); },
  isUndefined(v, m) { if (v !== undefined) fail(m, 'expected ' + show(v) + ' to be undefined'); },
  instanceOf(v, C, m) { if (!(v instanceof C)) fail(m, 'expected an instance of ' + C.name); },
  lengthOf(v, n, m) { if (v == null || v.length !== n) fail(m, 'expected length ' + n + ', got ' + (v == null ? v : v.length)); },
  include(hay, needle, m) { if (hay == null || hay.indexOf(needle) < 0) fail(m, 'expected ' + show(hay) + ' to include ' + show(needle)); },
  property(o, p, m) { if (o == null || !(p in Object(o))) fail(m, 'expected property ' + p); },
  notProperty(o, p, m) { if (o != null && p in Object(o)) fail(m, 'expected no property ' + p); },
  deepProperty(o, p, m) { if (!getPath(o, p).has) fail(m, 'expected deep property ' + p); },
  approximately(a, e, d, m) { if (Math.abs(a - e) > d) fail(m, 'expected ' + a + ' to be within ' + d + ' of ' + e); },
  sameMembers(a, b, m) {
    const ok = Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
      a.every((x) => b.indexOf(x) >= 0) && b.every((x) => a.indexOf(x) >= 0);
    if (!ok) fail(m, 'expected ' + show(a) + ' to have the same members as ' + show(b));
  },
  throws(fn, expected, m) { return throwsCheck(fn, expected, m); },
  doesNotThrow(fn, m) { try { fn(); } catch (e) { fail(m, 'expected no throw, got ' + e); } },
};

// ---- mocha's TDD interface ---------------------------------------------------------------
function makeSuite(title, parent) {
  return { title: title, parent: parent, setups: [], teardowns: [], items: [],
    ctx: Object.create(parent ? parent.ctx : null) };
}
function fullTitle(s, t) { const parts = [t]; for (let x = s; x && x.title; x = x.parent) parts.unshift(x.title); return parts.join(' › '); }

function callHook(fn, ctx) {
  if (fn.length > 0) return new Promise((resolve, reject) => { fn.call(ctx, (err) => (err ? reject(err) : resolve())); });
  return Promise.resolve().then(() => fn.call(ctx));
}

async function runSuite(s, results) {
  for (const item of s.items) {
    if (item.suite) { await runSuite(item.suite, results); continue; }
    const chain = [];
    for (let x = s; x; x = x.parent) chain.unshift(x);
    try {
      for (const x of chain) for (const h of x.setups) await callHook(h, s.ctx);
      await callHook(item.fn, s.ctx);
      for (const x of chain.slice().reverse()) for (const h of x.teardowns) await callHook(h, s.ctx);
      results.passed++;
    } catch (e) {
      results.failed++;
      results.failures.push(fullTitle(s, item.title) + ': ' + (e && e.message));
    }
  }
}

function run(opts) {
  opts = opts || {};
  const lunr = require('../hearts/lunr.js');
  const root = makeSuite('', null);
  let current = root;
  const g = global;
  const saved = {};
  const globals = {
    lunr: lunr, assert: assert,
    // Read at once (the original reads asynchronously), so an assertion that fails inside
    // the callback fails its test instead of the process.
    withFixture(name, fn) { let data; try { data = fs.readFileSync(path.join(HERE, 'lunr', 'fixtures', name)); } catch (e) { return fn(e); } fn(null, data); },
    suite(title, fn) { const s = makeSuite(title, current); current.items.push({ suite: s }); const prev = current; current = s; try { fn.call(s.ctx); } finally { current = prev; } },
    setup(fn) { current.setups.push(fn); },
    teardown(fn) { current.teardowns.push(fn); },
    test(title, fn) { current.items.push({ title: title, fn: fn }); },
  };
  for (const k of Object.keys(globals)) { saved[k] = g[k]; g[k] = globals[k]; }
  const files = fs.readdirSync(path.join(HERE, 'lunr')).filter((f) => /_test\.js$/.test(f)).sort();
  try {
    for (const f of files) {
      const file = path.join(HERE, 'lunr', f);
      delete require.cache[require.resolve(file)];
      require(file);
    }
  } finally { for (const k of Object.keys(globals)) g[k] = saved[k]; }
  // The tests use the globals while they run, so put them back for the run.
  for (const k of Object.keys(globals)) g[k] = globals[k];
  const results = { files: files.length, passed: 0, failed: 0, failures: [] };
  return runSuite(root, results).then(() => {
    for (const k of Object.keys(globals)) g[k] = saved[k];
    return results;
  });
}

module.exports = { run: run, assert: assert };

if (require.main === module) {
  run().then((r) => {
    for (const f of r.failures) process.stdout.write('FAIL ' + f + '\n');
    process.stdout.write('lunr (original tests, ' + r.files + ' files): ' + r.passed + ' passed, ' + r.failed + ' failed\n');
    process.exitCode = r.failed ? 1 : 0;
  });
}
