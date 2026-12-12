// The Chakra host's JavaScript side (host/windows/LurHost.cs runs this file first).
// LurHost.exe gives one global, __host, with a few native functions (files, stdout,
// environment). This file turns them into the host object the body expects (host/node.js
// describes it), adds a small CommonJS require, and starts the server. Lines from stdin
// arrive through __lur_line(line); the end of stdin through __lur_close().
//
// Not run yet: this was written on Linux and has not been run on Windows (README.md).
// Plain ES2017 (scripts/es2017.js checks it). No network on this host: host.net is null,
// so a plugin part that declares "net" stays off.
(function (native) {
  'use strict';
  var LUR = native.lurDir();                 // the Lur folder (holds boot/, kernel/, …)

  // Compile a CommonJS module once, by absolute path.
  var cache = {};
  function compile(file) {
    var code = native.readText(file).replace(/^﻿/, '');
    if (/\.json$/i.test(file)) return { exports: JSON.parse(code) };
    var fn = native.compile('(function (exports, require, module, __filename, __dirname) {' + code + '\n})', file);
    var module = { exports: {}, filename: file };
    cache[file.toLowerCase()] = module;
    fn.call(module.exports, module.exports, makeRequire(dirOf(file)), module, file, dirOf(file));
    return module;
  }
  function dirOf(file) { var i = Math.max(file.lastIndexOf('\\'), file.lastIndexOf('/')); return i > 0 ? file.slice(0, i) : file; }

  // host/path.js is the first module, so require can use it.
  var pathModule = { exports: {} };
  native.compile('(function (exports, require, module) {' + native.readText(LUR + '\\host\\path.js').replace(/^﻿/, '') + '\n})', LUR + '\\host\\path.js')
    .call(pathModule.exports, pathModule.exports, null, pathModule);
  var P = pathModule.exports.createPath('win32', function () { return native.cwd(); });

  function makeRequire(base) {
    return function require(name) {
      if (!/^(\.{1,2}[\\/]|[A-Za-z]:[\\/]|\\\\)/.test(name)) throw new Error("require('" + name + "'): this host has no module " + name + ' (the body and Chakra plugins require only their own files)');
      var full = P.resolve(base, name);
      if (!native.exists(full) && native.exists(full + '.js')) full += '.js';
      else if (native.stat(full) && JSON.parse(native.stat(full)).dir) full = P.join(full, 'index.js');
      var hit = cache[full.toLowerCase()];
      return hit ? hit.exports : compile(full).exports;
    };
  }

  // Bytes: the host hands files over as base64; the body only passes them on to plugins.
  function fromBase64(b64) {
    var table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', map = {};
    for (var k = 0; k < 64; k++) map[table[k]] = k;
    var clean = b64.replace(/[^A-Za-z0-9+/]/g, ''), out = new Uint8Array(Math.floor(clean.length * 3 / 4)), o = 0, buf = 0, bits = 0;
    for (var i = 0; i < clean.length; i++) {
      buf = (buf << 6) | map[clean[i]]; bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (buf >> bits) & 255; }
    }
    return o === out.length ? out : out.subarray(0, o);
  }

  function hostError(e) { return e instanceof Error ? e : new Error(String(e)); }
  var host = {
    name: 'chakra',
    version: native.version(),
    path: P,
    fs: {
      realpath: function (p) { return native.realpath(p); },
      stat: function (p) { var s = native.stat(p); return s ? JSON.parse(s) : null; },
      exists: function (p) { return native.exists(p); },
      read: function (p) { return fromBase64(native.readBase64(p)); },
      readText: function (p) { return native.readText(p); },
      list: function (dir) { return JSON.parse(native.list(dir)); },
      writeText: function (p, text) { native.writeText(p, String(text)); },
      rename: function (a, b) { native.rename(a, b); },
      mkdirp: function (p) { native.mkdirp(p); },
    },
    cwd: function () { return native.cwd(); },
    now: function () { return Date.now(); },
    randomHex: function (n) { return native.randomHex(n); },
    env: function (name) { var v = native.env(name); return v == null ? undefined : v; },
    net: null,          // no network on this host
    timers: null,       // the kernel runs without timers (no request timeouts)
    stdio: function (server, banner) {
      this.__server = server;
      if (banner) native.printErr(banner + '\n');
    },
    write: function (line) { native.print(line); },
    exit: function (code) { native.exit(code || 0); },
  };

  var boot, built;
  try {
    boot = makeRequire(LUR)(LUR + '\\boot\\server.js');
    built = boot.build(JSON.parse(native.args()), null, host);
  } catch (e) {
    native.printErr('lur: ' + hostError(e).message + '\n');
    native.exit(2);
    return;
  }
  for (var i = 0; i < built.catalog.problems.length; i++) native.printErr('lur: not loaded: ' + built.catalog.problems[i] + '\n');
  var o = built.options;
  host.stdio(built.server, 'lur ' + require0('version') + ' ready on chakra, root ' + o.root + (o.memory ? ', memory ' + o.memory : '') + ', plugins ' + built.plugins.join(','));
  function require0() { return makeRequire(LUR)(LUR + '\\boot\\version.js').VERSION; }

  // LurHost.exe calls these, then runs the promise jobs they queued.
  this.__lur_line = function (line) { built.server.feed(line); };
  this.__lur_close = function () { built.server.close(); };
}).call(this, __host);
