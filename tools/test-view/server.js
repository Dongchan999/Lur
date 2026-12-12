'use strict';
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { build } = require('../../bin/lur');
const root = path.resolve(__dirname, '../..');
const key = crypto.randomBytes(24).toString('hex');
const assets = { '/': 'index.html', '/app.js': 'app.js' };
let testRun;

async function suite() {
  if (!testRun) testRun = promisify(execFile)(process.execPath, ['test/run.js'], {
    cwd: root, timeout: 90000, windowsHide: true
  }).then(r => ({ passed: true, output: r.stdout })).catch(e => ({
    passed: false, output: [e.stdout, e.stderr, e.message].filter(Boolean).join('\n')
  })).finally(() => { testRun = null; });
  return testRun;
}

function inspect(input) {
  const { file, data, mode, term, sheet, refs, addresses } = input;
  if (typeof file !== 'string' || file.length > 200 || /[<>:"/\\|?*\x00-\x1f]/.test(file) ||
      /^(con|prn|aux|nul|com\d|lpt\d)\./i.test(file) || !/\.(txt|xlsx)$/i.test(file))
    throw Error('TXT 또는 XLSX 파일을 선택하세요.');
  if (typeof data !== 'string' || data.length > 2666668) throw Error('파일은 2,000,000바이트까지 읽을 수 있습니다.');
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > 2000000) throw Error('파일 크기 한도를 넘었습니다.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lur-view-'));
  try {
    fs.writeFileSync(path.join(dir, file), bytes);
    let reply;
    const { server } = build(['--root', dir, '--plugins', 'document.sheet'], { write(line) { reply = JSON.parse(line); } });
    let id = 0;
    function rpc(method, params) {
      reply = null;
      server.handle({ jsonrpc: '2.0', id: ++id, method, params });
      if (!reply || reply.error) throw Error(reply?.error?.message || 'MCP 응답이 없습니다.');
      return reply.result;
    }
    rpc('initialize', { clientInfo: { name: 'lur-test-view', version: '1' }, capabilities: {} });
    server.handle({ jsonrpc: '2.0', method: 'notifications/initialized' });
    function call(name, args) {
      const r = rpc('tools/call', { name: 'urtzi_' + name, arguments: { path: file, ...args } });
      if (r.isError) throw Error(r.content[0].text);
      return r.structuredContent;
    }
    if (mode === 'check') {
      if (!Array.isArray(addresses) || !addresses.length || addresses.length > 50) throw Error('저장된 근거를 확인하세요.');
      return addresses.map(address => call('resolve', { address }));
    }
    if (mode === 'preview') {
      if (/\.xlsx$/i.test(file)) {
        const grid = call('sheet', {range:'A1:F8'});
        const cells = [];
        grid.rows.forEach((row, i) => row.forEach((value, j) => {
          if (value != null && String(value).trim()) cells.push(String.fromCharCode(65+j) + (i+1));
        }));
        const picks = cells.slice(0, 4);
        const cited = picks.length ? call('sheet', {range:'A1', sheet:grid.sheet, cite:picks}).cited : [];
        return {sheet:grid.sheet, rows:grid.rows, refs:picks, baseline:cited.map(c => ({
          label:grid.sheet+'!'+c.ref, value:c.value, address:c.address, error:c.error
        }))};
      }
      const doc = call('render', {includeText:true, maxLines:0});
      return {text:doc.text.slice(0,1200)};
    }
    if (mode !== 'capture') throw Error('지원하지 않는 작업입니다.');
    if (/\.xlsx$/i.test(file)) {
      if (!Array.isArray(refs) || !refs.length || refs.length > 50) throw Error('셀 주소를 1~50개 입력하세요.');
      const r = call('sheet', { ...(sheet ? {sheet} : {}), range: refs[0], cite: refs });
      return r.cited.map(c => ({ label: r.sheet + '!' + c.ref, value: c.value, address: c.address, error: c.error }));
    }
    if (typeof term !== 'string' || !term.trim()) throw Error('찾을 구절을 입력하세요.');
    const r = call('query', { find: term });
    return r.hits.slice(0, 50).map(h => ({ label: call('resolve', {address: h.address}).where, value: term, address: h.address }));
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
}

const server = http.createServer(async (req, res) => {
  const host = '127.0.0.1:' + server.address().port;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'");
  function json(status, body) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
    res.end(JSON.stringify(body));
  }
  if (req.headers.host !== host) return json(403, {error:'잘못된 연결입니다.'});
  if (req.method === 'GET' && Object.hasOwn(assets, req.url)) {
    res.setHeader('Content-Type', req.url === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8');
    return res.end(fs.readFileSync(path.join(__dirname, assets[req.url])));
  }
  if (req.method !== 'POST' || !['/inspect','/tests'].includes(req.url)) return json(404, {});
  if (req.headers.origin !== 'http://' + host || req.headers['x-lur-key'] !== key) return json(403, {error:'실행기에서 화면을 다시 여세요.'});
  try {
    if (req.url === '/tests') return json(200, await suite());
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 3000000) return json(413, {error:'파일 크기 한도를 넘었습니다.'});
      chunks.push(chunk);
    }
    json(200, inspect(JSON.parse(Buffer.concat(chunks).toString('utf8'))));
  } catch (e) { json(400, {error:e.message}); }
});
module.exports = { inspect };
if (require.main === module) server.listen(0, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/#' + key;
  console.log('Lur · 브라우저가 열리지 않으면 아래 주소를 여세요. 종료는 Ctrl+C입니다.\n' + url);
  if (process.platform === 'win32' && !process.argv.includes('--no-open'))
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {windowsHide:true}).on('error', () => console.log('주소를 브라우저에 붙여 넣으세요.'));
});

