// The body's one way out of this PC: reading one web page, for any plugin that declared
// the "net" capability. Plugins never fetch by themselves; they ask here.
//
//   http and https only, no user:password in the address
//   no private, loopback or link-local addresses (a page cannot make Lur reach into the
//   person's own network), checked again after every redirect
//   at most 5 redirects, 3 MB, 15 seconds; HTML or plain text only
//   the person's web.fetch lease must cover the site (every hop); a session marked
//   "sensitive" never goes out; a page read marks the session "external"
//
// createNet({ host, policy, agent }) -> { gate(cliName), fetchPage, privateAddress, checkUrl, LIMITS }
// Plain ES2017 (no for-await): a host's own engine may run it.
'use strict';

const LIMITS = { bytes: 3 * 1024 * 1024, ms: 15000, redirects: 5 };

function fail(msg) { const e = new Error(msg); e.toolError = true; e.web = true; return e; }

function isIPv4(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  return !!m && m.slice(1).every((n) => Number(n) <= 255 && (n === '0' || n[0] !== '0'));
}
function isIP(s) { return isIPv4(s) || (s.indexOf(':') >= 0 && hextets(s) != null); }

function privateV4(ip) {
  const n = ip.split('.').map(Number), a = n[0], b = n[1], c = n[2];
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224 ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
}
// An IPv6 address as eight 16-bit numbers, or null. Accepts :: and a dotted IPv4 tail.
function hextets(ip) {
  let v = ip.toLowerCase().replace(/%.*$/, '');
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(v);
  if (tail) {
    if (!isIPv4(tail[1])) return null;
    const n = tail[1].split('.').map(Number);
    v = v.slice(0, -tail[1].length) + ((n[0] << 8) | n[1]).toString(16) + ':' + ((n[2] << 8) | n[3]).toString(16);
  }
  const halves = v.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [], rest = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = halves.length === 2 ? 8 - head.length - rest.length : 0;
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
  const zeros = []; for (let i = 0; i < fill; i++) zeros.push('0');
  const all = head.concat(zeros, rest);
  if (all.length !== 8 || all.some((h) => !/^[0-9a-f]{1,4}$/.test(h))) return null;
  return all.map((h) => parseInt(h, 16));
}
const v4of = (hi, lo) => [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');
// Loopback, private, link-local, multicast and reserved addresses, including IPv4 hidden in
// IPv6: mapped (::ffff:a.b.c.d, also written ::ffff:7f00:1), compatible (::a.b.c.d),
// NAT64 (64:ff9b::/96, 64:ff9b:1::/48) and 6to4 (2002::/16). Teredo (2001::/32) is refused.
function privateAddress(ip) {
  if (isIPv4(ip)) return privateV4(ip);
  const h = hextets(ip);
  if (!h) return true;                                   // not an address we understand: refuse
  const zero6 = h.slice(0, 6).every((x) => x === 0);
  if (zero6 && h[6] === 0 && h[7] <= 1) return true;     // :: and ::1
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) return privateV4(v4of(h[6], h[7]));
  if (zero6) return privateV4(v4of(h[6], h[7]));
  if (h[0] === 0x64 && h[1] === 0xff9b && (h.slice(2, 6).every((x) => x === 0) || h[2] === 1)) return privateV4(v4of(h[6], h[7]));
  if (h[0] === 0x2002) return privateV4(v4of(h[1], h[2]));
  if (h[0] === 0x2001 && h[1] === 0) return true;        // Teredo
  if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true;   // discard prefix
  if (h[0] === 0x2001 && h[1] === 0x0db8) return true;   // documentation
  return (h[0] & 0xfe00) === 0xfc00 || (h[0] & 0xffc0) === 0xfe80 || (h[0] & 0xffc0) === 0xfec0 || (h[0] & 0xff00) === 0xff00;
}

function checkUrl(text) {
  let u;
  try { u = new URL(String(text).trim()); } catch (_) { throw fail('not a web address: ' + text); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw fail('only http and https addresses can be read');
  if (u.username || u.password) throw fail('addresses with a user name or password are not read');
  u.hash = '';
  return u;
}

// Charset: the header first, then <meta charset> or http-equiv in the first 4 KB.
function charsetOf(type, headText) {
  const fromHeader = /charset\s*=\s*["']?([\w-]+)/i.exec(type || '');
  if (fromHeader) return fromHeader[1].toLowerCase();
  const meta = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(headText);
  return meta ? meta[1].toLowerCase() : 'utf-8';
}
function decode(bytes, charset) {
  const names = { 'ks_c_5601-1987': 'euc-kr', 'ks_c_5601': 'euc-kr', cp949: 'euc-kr', 'x-windows-949': 'euc-kr', 'utf8': 'utf-8' };
  try { return new TextDecoder(names[charset] || charset).decode(bytes); }
  catch (_) { return new TextDecoder('utf-8').decode(bytes); }
}
function latin1(bytes, n) { let s = ''; for (let i = 0; i < Math.min(n, bytes.length); i++) s += String.fromCharCode(bytes[i]); return s; }

function readLimited(res, max) {
  if (!res.body || typeof res.body.getReader !== 'function') return res.arrayBuffer().then((b) => new Uint8Array(b));
  const reader = res.body.getReader(), chunks = [];
  let total = 0;
  function next() {
    return reader.read().then((r) => {
      if (r.done) {
        const all = new Uint8Array(total); let at = 0;
        for (const c of chunks) { all.set(c, at); at += c.length; }
        return all;
      }
      total += r.value.length;
      if (total > max) { reader.cancel(); throw fail('the page is larger than ' + Math.round(max / 1024 / 1024) + ' MB'); }
      chunks.push(r.value);
      return next();
    });
  }
  return next();
}

function createNet(opts) {
  const host = opts.host, policy = opts.policy || null;
  const agent = opts.agent || 'Lur (static reader; no scripts)';
  const hnet = host.net;

  function checkHost(u, o) {
    if (o.allowPrivate) return Promise.resolve();
    const name = u.hostname.replace(/^\[|\]$/g, '');
    const found = isIP(name) ? Promise.resolve([name]) : hnet.lookup(name);
    return found.then((addresses) => {
      if (!addresses.length) throw fail('the address does not resolve: ' + name);
      if (addresses.some(privateAddress)) throw fail('refusing to read a private or local network address: ' + name);
    });
  }

  // o: { allowPrivate, allowRedirect(url), maxBytes, timeoutMs }. allowPrivate is for tests only.
  function fetchPage(address, o) {
    o = o || {};
    if (!hnet) return Promise.reject(fail('this host cannot reach the network'));
    let u;
    try { u = checkUrl(address); } catch (e) { return Promise.reject(e); }
    const ms = o.timeoutMs || LIMITS.ms;
    const controller = hnet.abortable ? hnet.abortable() : null;
    let timedOut = false;
    const timer = host.timers ? host.timers.set(() => { timedOut = true; if (controller) controller.abort(); }, ms) : null;
    const stop = () => { if (timer != null) host.timers.clear(timer); };
    function hop(n) {
      return checkHost(u, o).then(() => hnet.fetch(u.href, { redirect: 'manual', signal: controller ? controller.signal : undefined,
        headers: { 'user-agent': agent, accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1' } })
        .catch((e) => { throw fail(timedOut ? 'the page took longer than ' + (ms / 1000) + ' seconds' : 'could not reach ' + u.host + ': ' + e.message); }))
        .then((res) => {
          if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
            if (n >= LIMITS.redirects) throw fail('too many redirects');
            u = checkUrl(new URL(res.headers.get('location'), u).href);
            if (res.body && res.body.cancel) res.body.cancel();
            if (o.allowRedirect) o.allowRedirect(u);
            return hop(n + 1);
          }
          if (!res.ok) throw fail('the site answered HTTP ' + res.status);
          const type = res.headers.get('content-type') || '';
          const media = type.split(';')[0].trim().toLowerCase();
          const kind = media === 'text/html' || media === 'application/xhtml+xml' ? 'html' : media === 'text/plain' ? 'txt' : null;
          if (!kind) throw fail('not a web page (' + (type.split(';')[0] || 'unknown type') + ')');
          return readLimited(res, o.maxBytes || LIMITS.bytes).then((bytes) => {
            const charset = charsetOf(type, latin1(bytes, 4096));
            return { url: u.href, status: res.status, type: kind, charset: charset, bytes: bytes, text: decode(bytes, charset), fetched: new Date(host.now()).toISOString() };
          });
        });
    }
    return hop(0).then((page) => { stop(); return page; }, (e) => { stop(); throw e; });
  }

  // The gate a plugin part with "net" receives. cliName goes into refusal messages.
  function gate(cliName) {
    const testPrivate = host.env('LUR_TEST_ALLOW_PRIVATE') === '1' || host.env('URTZI_TEST_ALLOW_PRIVATE') === '1';
    function allowed(name) {
      const ok = policy.allow('web.fetch', [name]);
      return ok.noRules ? { ok: false, reason: 'there is no rules file, so no site has been allowed' } : ok;
    }
    function check(name) {
      if (policy.tainted('sensitive')) throw fail('web reading is off for this session because it has read sensitive material (nothing should leave this PC with it). Tell the person; a new session can read the web.');
      const ok = allowed(name);
      if (!ok.ok) throw fail('not allowed to read ' + name + ': ' + ok.reason + '. Only the person can allow web reading (Urtzi settings, or: ' + cliName + ' rules <rules.json> grant web.fetch --scope ' + name + ' --for 1h).');
    }
    return {
      // Fetch one page under every rule above.
      get(address) {
        let u;
        try { u = checkUrl(address); check(u.hostname); } catch (e) { return Promise.reject(e); }
        return fetchPage(u.href, { allowPrivate: testPrivate, allowRedirect(next) {
          if (policy.tainted('sensitive') || !allowed(next.hostname).ok) throw fail('the redirect destination is not allowed');
        } }).then((page) => {
          const final = new URL(page.url).hostname;
          if (final !== u.hostname) { const ok = allowed(final); if (!ok.ok) throw fail('the page redirected to ' + final + ', which is not allowed: ' + ok.reason); }
          check(final);
          policy.mark('external');
          return page;
        });
      },
      // Use a page fetched earlier in this session again: the rules are checked again now.
      reuse(page) {
        try { check(new URL(page.url).hostname); } catch (e) { throw fail('web reading is no longer allowed: ' + e.message); }
        policy.mark('external');
        return page;
      },
      check(address) { check(checkUrl(address).hostname); },
    };
  }

  return { gate: gate, fetchPage: fetchPage, privateAddress: privateAddress, checkUrl: checkUrl, LIMITS: LIMITS };
}

module.exports = { createNet: createNet, privateAddress: privateAddress, checkUrl: checkUrl, isIPv4: isIPv4, LIMITS: LIMITS };
