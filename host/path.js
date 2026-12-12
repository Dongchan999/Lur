// Paths without Node: the same answers as Node's path.win32 and path.posix for what the
// body uses (resolve, join, normalize, relative, dirname, basename, extname, isAbsolute,
// sep). For hosts that have no path module (host/windows/, the Chakra host).
//   createPath('win32', cwd) / createPath('posix', cwd)
// cwd() gives the current folder when a relative path is resolved.
// Plain ES2017, no host modules. test/run.js compares it with Node's own path.
'use strict';

function createPath(flavor, cwd) {
  const win = flavor === 'win32';
  const sep = win ? '\\' : '/';
  const isSep = win ? (c) => c === '/' || c === '\\' : (c) => c === '/';

  // { root, rest }: root is "", "/", "C:", "C:\", "\\server\share\" (win32).
  function splitRoot(p) {
    if (!win) return p[0] === '/' ? { root: '/', rest: p.slice(1) } : { root: '', rest: p };
    if (isSep(p[0]) && isSep(p[1])) {
      // UNC: \\server\share\rest
      const m = /^[\\/]{2}([^\\/]+)[\\/]+([^\\/]+)(?:[\\/]+|$)(.*)$/.exec(p);
      if (m) return { root: '\\\\' + m[1] + '\\' + m[2] + '\\', rest: m[3] };
    }
    const d = /^([A-Za-z]:)(.*)$/.exec(p);
    if (d) return isSep(d[2][0]) ? { root: d[1] + '\\', rest: d[2].slice(1) } : { root: d[1], rest: d[2] };
    if (isSep(p[0])) return { root: p[0], rest: p.slice(1) };
    return { root: '', rest: p };
  }
  function isAbsolute(p) {
    if (!win) return p[0] === '/';
    const r = splitRoot(p).root;
    return r.length === 1 || (r.length > 2 && isSep(r[r.length - 1]));
  }
  function parts(rest, keepUp) {
    const out = [];
    for (const s of rest.split(win ? /[\\/]+/ : /\/+/)) {
      if (!s || s === '.') continue;
      if (s === '..') { if (out.length && out[out.length - 1] !== '..') out.pop(); else if (keepUp) out.push('..'); }
      else out.push(s);
    }
    return out;
  }
  function normalize(p) {
    if (p === '') return '.';
    const r = splitRoot(p), abs = r.root !== '' && (r.root === '/' || isSep(r.root[r.root.length - 1]));
    const list = parts(r.rest, !abs);
    const trailing = isSep(p[p.length - 1]) && list.length;
    let body = list.join(sep);
    if (!body && !abs && !r.root) body = '.';
    let root = r.root;
    if (win && root) root = root.replace(/\//g, '\\');
    return root + body + (trailing ? sep : '');
  }
  function join() {
    const list = Array.prototype.slice.call(arguments).filter((s) => s !== '');
    return list.length ? normalize(list.join(sep)) : '.';
  }
  // Right to left until the path is absolute (and, on win32, has its drive or share).
  function resolve() {
    const args = Array.prototype.slice.call(arguments);
    if (!win) {
      let tail = '';
      for (let i = args.length - 1; i >= -1; i--) {
        const p = i >= 0 ? args[i] : cwd();
        if (!p) continue;
        tail = p + '/' + tail;
        if (p[0] === '/') break;
      }
      return '/' + parts(tail, false).join('/');
    }
    let device = '', tail = '', absolute = false;
    for (let i = args.length - 1; i >= -1; i--) {
      let p;
      if (i >= 0) p = args[i];
      else {
        const c = cwd(), cd = deviceOf(splitRoot(c).root);
        p = !device || cd.toLowerCase() === device.toLowerCase() ? c : device + '\\';
      }
      if (!p) continue;
      const r = splitRoot(p), d = deviceOf(r.root), abs = r.root !== '' && isSep(r.root[r.root.length - 1]);
      if (d && device && d.toLowerCase() !== device.toLowerCase()) continue;
      if (!device && d) device = d;
      if (!absolute) { tail = r.rest + '\\' + tail; absolute = abs; }
      if (device && absolute) break;
    }
    const body = parts(tail, false).join('\\');
    return device + '\\' + body;
  }
  function deviceOf(root) {
    if (/^[A-Za-z]:/.test(root)) return root.slice(0, 2);
    if (root.length > 2 && isSep(root[0]) && isSep(root[1])) return root.replace(/[\\/]+$/, '').replace(/\//g, '\\');
    return '';
  }
  function relative(from, to) {
    from = resolve(from); to = resolve(to);
    if (from === to) return '';
    const a = splitRoot(from), b = splitRoot(to);
    const same = win ? a.root.toLowerCase() === b.root.toLowerCase() : a.root === b.root;
    if (!same) return to;
    const x = parts(a.rest, false), y = parts(b.rest, false);
    let i = 0;
    while (i < x.length && i < y.length && (win ? x[i].toLowerCase() === y[i].toLowerCase() : x[i] === y[i])) i++;
    const up = [];
    for (let k = i; k < x.length; k++) up.push('..');
    return up.concat(y.slice(i)).join(sep);
  }
  function basename(p, ext) {
    let end = p.length;
    while (end > 0 && isSep(p[end - 1])) end--;
    let start = end;
    while (start > 0 && !isSep(p[start - 1]) && !(win && start === 2 && p[1] === ':')) start--;
    let b = p.slice(start, end);
    if (ext && b !== ext && b.slice(-ext.length) === ext) b = b.slice(0, -ext.length);
    return b;
  }
  function dirname(p) {
    const r = splitRoot(p);
    let end = p.length;
    while (end > r.root.length && isSep(p[end - 1])) end--;
    while (end > r.root.length && !isSep(p[end - 1])) end--;
    end--;   // one separator, as Node drops it
    if (end <= r.root.length) return r.root || '.';
    return p.slice(0, end);
  }
  function extname(p) {
    const b = basename(p), i = b.lastIndexOf('.');
    return i <= 0 || b === '..' ? '' : b.slice(i);
  }
  return { sep: sep, delimiter: win ? ';' : ':', isAbsolute: isAbsolute, normalize: normalize, join: join,
    resolve: resolve, relative: relative, basename: basename, dirname: dirname, extname: extname };
}

module.exports = { createPath: createPath };
