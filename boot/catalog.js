// Installed plugins: every folder under plugins/ (and any --plugin-dir) that has a
// plugin.json. The declaration is read as data, without running the plugin's code, so the
// person (lur-cli plugins) and the policy can see what a plugin says it does first.
//
// plugin.json (docs/PLUGIN.md):
//   { "name": "folder", "title": "…", "version": "0.1.0", "prefix": "folder_",
//     "hosts": ["node"],                     optional: hosts it runs on (default: any)
//     "leases": ["memory.propose"],          optional: lease actions it asks the person for
//     "main": "index.js",                    optional
//     "parts": [ { "name": "read", "does": ["read"], "always": true, "about": "…" },
//                { "name": "web", "does": ["read", "net"], "default": true } ],
//     "cli": { "main": "cli.js", "commands": ["render"] },    optional: the person's commands it adds to lur-cli
//     "origins": [ { "name": "Lunr", "version": "2.3.9", "license": "MIT",
//                    "copyright": "…", "source": "…", "files": ["hearts/lunr.js"] } ] }
//                                            optional: code it took from other projects, shown in
//                                            lur_plugins and lur-cli plugins (ORIGINS.md has the rest)
// Plain ES2017, no host modules.
'use strict';

const CAPABILITIES = ['read', 'write', 'net'];
const NAME = /^[a-z][a-z0-9-]{0,31}$/;
const PREFIX = /^[a-z][a-z0-9]{0,15}_$/;
const ACTION = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/;
const RESERVED_PREFIX = 'lur_';

function problem(where, msg) { return new Error('plugin ' + where + ': ' + msg); }

// Checks a declaration; returns it normalised or throws a message naming the field.
function check(m, folder) {
  const where = m && typeof m.name === 'string' ? m.name : folder;
  if (!m || typeof m !== 'object') throw problem(where, 'plugin.json must hold an object');
  if (!NAME.test(m.name || '')) throw problem(where, 'name must be lower-case letters, digits and -, at most 32');
  if (!PREFIX.test(m.prefix || '')) throw problem(where, 'prefix must be lower-case letters and digits ending in _, like "folder_"');
  if (m.prefix === RESERVED_PREFIX) throw problem(where, 'the prefix lur_ belongs to the body');
  if (m.hosts != null && (!Array.isArray(m.hosts) || m.hosts.some((h) => typeof h !== 'string'))) throw problem(where, 'hosts must be a list of host names');
  if (m.leases != null && (!Array.isArray(m.leases) || m.leases.some((a) => !ACTION.test(a)))) throw problem(where, 'leases must be names like memory.propose');
  if ((m.leases || []).indexOf('web.fetch') >= 0) throw problem(where, 'web.fetch is the body\'s own lease; declare the net capability instead');
  if (!Array.isArray(m.parts) || !m.parts.length) throw problem(where, 'parts must be a non-empty list');
  const seen = {};
  for (const q of m.parts) {
    if (!q || !NAME.test(q.name || '')) throw problem(where, 'every part needs a name like "read"');
    if (seen[q.name]) throw problem(where, 'part ' + q.name + ' is declared twice');
    seen[q.name] = true;
    if (!Array.isArray(q.does) || q.does.some((c) => CAPABILITIES.indexOf(c) < 0)) throw problem(where, 'part ' + q.name + ': does must list capabilities among ' + CAPABILITIES.join(', ') + ' (or be empty)');
  }
  if (m.origins != null) {
    if (!Array.isArray(m.origins)) throw problem(where, 'origins must be a list');
    for (const o of m.origins) {
      if (!o || typeof o.name !== 'string' || !o.name || typeof o.license !== 'string' || !o.license) throw problem(where, 'every origin needs a name and a license');
      for (const k of ['version', 'copyright', 'source']) if (o[k] != null && typeof o[k] !== 'string') throw problem(where, 'origin ' + o.name + ': ' + k + ' must be text');
      if (o.files != null && (!Array.isArray(o.files) || o.files.some((f) => typeof f !== 'string'))) throw problem(where, 'origin ' + o.name + ': files must be a list of paths');
    }
  }
  if (m.cli != null && (!m.cli || !Array.isArray(m.cli.commands) || m.cli.commands.some((c) => !NAME.test(c)))) throw problem(where, 'cli.commands must be a list of command names');
  return {
    name: m.name, title: m.title || m.name, version: m.version || '0.0.0', prefix: m.prefix,
    hosts: m.hosts || null, leases: m.leases || [], main: m.main || 'index.js',
    parts: m.parts.map((q) => ({ name: q.name, does: q.does.slice(), always: !!q.always, default: q.default !== false, about: q.about || q.title || null })),
    cli: m.cli ? { main: m.cli.main || 'cli.js', commands: m.cli.commands.slice() } : null,
    description: m.description || null,
    origins: (m.origins || []).map((o) => ({ name: o.name, version: o.version || null, license: o.license,
      copyright: o.copyright || null, source: o.source || null, files: (o.files || []).slice() })),
  };
}

// scan(host, dirs) -> { plugins: [{ dir, manifest }], problems: [message] }
// A broken declaration is reported, not loaded; two plugins with one name or prefix are refused.
function scan(host, dirs) {
  const P = host.path, F = host.fs;
  const plugins = [], problems = [], names = {}, prefixes = {};
  for (const base of dirs) {
    let entries;
    try { entries = F.list(base); } catch (_) { continue; }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      if (!e.dir || /^\./.test(e.name)) continue;
      const dir = P.join(base, e.name), file = P.join(dir, 'plugin.json');
      if (!F.exists(file)) continue;
      let m;
      try { m = check(JSON.parse(F.readText(file).replace(/^﻿/, '')), e.name); }
      catch (err) { problems.push(err instanceof SyntaxError ? 'plugin ' + e.name + ': plugin.json is not JSON' : err.message); continue; }
      if (names[m.name]) { problems.push('plugin ' + m.name + ': installed twice (' + names[m.name] + ', ' + dir + ')'); continue; }
      if (prefixes[m.prefix]) { problems.push('plugin ' + m.name + ': prefix ' + m.prefix + ' is already used by ' + prefixes[m.prefix]); continue; }
      names[m.name] = dir; prefixes[m.prefix] = m.name;
      plugins.push({ dir: dir, manifest: m });
    }
  }
  return { plugins: plugins, problems: problems };
}

module.exports = { scan: scan, check: check, CAPABILITIES: CAPABILITIES, RESERVED_PREFIX: RESERVED_PREFIX };
