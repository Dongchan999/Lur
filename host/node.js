// The Node.js host: the only place in the body that uses Node's own modules.
// The body (kernel/, policy/, boot/) gets everything it needs from a host object, so
// the same body can run on another JavaScript engine (host/windows/ for Chakra).
//
//   host = { name, version, path, fs, cwd(), now(), randomHex(n), env(name), net, timers, stdio }
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function stat(p) {
  let st;
  try { st = fs.statSync(p); } catch (_) { return null; }
  return { file: st.isFile(), dir: st.isDirectory(), size: st.size, mtimeMs: st.mtimeMs };
}

const host = {
  name: 'node',
  version: process.version,
  path,
  fs: {
    realpath: (p) => fs.realpathSync(p),
    stat,
    exists: (p) => fs.existsSync(p),
    read: (p) => fs.readFileSync(p),                    // bytes (a Buffer here)
    readText: (p) => fs.readFileSync(p, 'utf8'),
    list: (dir) => fs.readdirSync(dir, { withFileTypes: true }).map((d) => ({ name: d.name, dir: d.isDirectory(), file: d.isFile() })),
    writeText: (p, text) => fs.writeFileSync(p, text),
    rename: (a, b) => fs.renameSync(a, b),
    mkdirp: (p) => fs.mkdirSync(p, { recursive: true }),
  },
  cwd: () => process.cwd(),
  now: () => Date.now(),
  randomHex: (n) => crypto.randomBytes(n).toString('hex'),
  env: (name) => process.env[name],
  // Going out to the network: Node 18+ has fetch; lookup resolves a name to addresses.
  net: typeof fetch === 'function' ? {
    fetch: (url, init) => fetch(url, init),
    lookup: (name) => require('dns').promises.lookup(name, { all: true }).then((list) => list.map((a) => a.address)),
    abortable: () => new AbortController(),
  } : null,
  timers: { set: (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; }, clear: (t) => clearTimeout(t) },
  // One JSON-RPC message per line on stdin; answers on stdout; notes on stderr.
  stdio(server, banner) {
    const rl = require('readline').createInterface({ input: process.stdin, crlfDelay: Infinity });
    rl.on('line', (line) => server.feed(line));
    rl.on('close', () => server.close());
    if (banner) process.stderr.write(banner + '\n');
  },
  write: (line) => process.stdout.write(line),
  exit: (code) => process.exit(code),
};

module.exports = host;
