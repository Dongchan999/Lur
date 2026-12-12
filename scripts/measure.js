#!/usr/bin/env node
// Size and start-up measure with budgets: node scripts/measure.js [--json]
// Exit 1 when a budget is exceeded, so a release cannot grow by accident.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const HERE = path.join(__dirname, '..');
// Budgets for 0.0.x. Raise them on purpose, in the same commit as the reason.
// The body (bin, boot, kernel, policy, host) has its own budget since 0.0.3: plugins
// grow, the frame that guards them should not.
const BUDGET = { totalBytes: 5 * 1024 * 1024, bodyBytes: 192 * 1024, kernelBytes: 64 * 1024, policyBytes: 64 * 1024, startMs: 1500 };
const LAYERS = ['bin', 'boot', 'kernel', 'policy', 'host', 'plugins', 'docs', 'test', 'scripts', 'tools', 'assets'];
const BODY = ['bin', 'boot', 'kernel', 'policy', 'host'];

function sizeOf(dir) {
  let bytes = 0, files = 0;
  const walk = (p) => { for (const d of fs.readdirSync(p, { withFileTypes: true })) {
    const f = path.join(p, d.name);
    if (d.isDirectory()) { if (!/^(\.|node_modules)/.test(d.name)) walk(f); } else { bytes += fs.statSync(f).size; files++; }
  } };
  if (fs.statSync(dir).isDirectory()) walk(dir); else { bytes = fs.statSync(dir).size; files = 1; }
  return { bytes, files };
}

function startTime() {
  return new Promise((resolve, reject) => {
    const t0 = process.hrtime.bigint();
    const p = spawn(process.execPath, [path.join(HERE, 'bin', 'lur.js'), '--root', HERE], { stdio: ['pipe', 'pipe', 'ignore'] });
    let buf = '';
    p.stdout.on('data', (d) => {
      buf += d;
      if (buf.includes('\n')) {
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        p.stdin.end(); p.kill();
        resolve(Math.round(ms));
      }
    });
    p.on('error', reject);
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
  });
}

(async () => {
  const layers = {};
  let total = 0, files = 0;
  for (const l of LAYERS) { const p = path.join(HERE, l); if (!fs.existsSync(p)) continue; layers[l] = sizeOf(p); total += layers[l].bytes; files += layers[l].files; }
  for (const f of fs.readdirSync(HERE)) { const p = path.join(HERE, f); if (fs.statSync(p).isFile()) { total += fs.statSync(p).size; files++; } }
  const body = BODY.reduce((n, l) => n + (layers[l] ? layers[l].bytes : 0), 0);
  const plugins = {};
  for (const d of fs.readdirSync(path.join(HERE, 'plugins'), { withFileTypes: true })) if (d.isDirectory()) plugins[d.name] = sizeOf(path.join(HERE, 'plugins', d.name));
  const runs = [];
  for (let i = 0; i < 5; i++) runs.push(await startTime());
  runs.sort((a, b) => a - b);
  const result = { totalBytes: total, bodyBytes: body, files, layers, plugins, startMs: runs[2], node: process.version };
  const over = [];
  if (total > BUDGET.totalBytes) over.push('total ' + total + ' > ' + BUDGET.totalBytes);
  if (body > BUDGET.bodyBytes) over.push('body ' + body + ' > ' + BUDGET.bodyBytes);
  if (layers.kernel && layers.kernel.bytes > BUDGET.kernelBytes) over.push('kernel ' + layers.kernel.bytes + ' > ' + BUDGET.kernelBytes);
  if (layers.policy && layers.policy.bytes > BUDGET.policyBytes) over.push('policy ' + layers.policy.bytes + ' > ' + BUDGET.policyBytes);
  if (result.startMs > BUDGET.startMs) over.push('start ' + result.startMs + 'ms > ' + BUDGET.startMs + 'ms');
  result.budget = BUDGET; result.over = over;
  if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  else {
    const kb = (b) => (b / 1024).toFixed(1) + ' KB';
    process.stdout.write('Lur size and start-up (' + process.version + ')\n');
    for (const l of Object.keys(layers)) process.stdout.write('  ' + l.padEnd(8) + kb(layers[l].bytes).padStart(10) + '  ' + layers[l].files + ' files\n');
    for (const n of Object.keys(plugins)) process.stdout.write('    ' + n.padEnd(10) + kb(plugins[n].bytes).padStart(8) + '  ' + plugins[n].files + ' files\n');
    process.stdout.write('  body    ' + kb(body).padStart(10) + '  ' + BODY.join(' + ') + ' (budget ' + kb(BUDGET.bodyBytes) + ')\n');
    process.stdout.write('  total   ' + kb(total).padStart(10) + '  ' + files + ' files (budget ' + kb(BUDGET.totalBytes) + ')\n');
    process.stdout.write('  start   ' + (result.startMs + ' ms').padStart(10) + '  median of 5, to the first answer (budget ' + BUDGET.startMs + ' ms)\n');
    process.stdout.write(over.length ? 'OVER BUDGET: ' + over.join('; ') + '\n' : 'within budget\n');
  }
  process.exitCode = over.length ? 1 : 0;
})();
