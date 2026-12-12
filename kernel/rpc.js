// MCP messages: JSON-RPC 2.0, one message per line. No host modules: the host feeds
// lines in (feed) and says when input ends (close); answers go out through write.
//
//   createServer({ info, instructions, registry, decorate, write, onIdle, timers, protocols })
//     -> { handle, feed, close, request, client, protocol }
//
// decorate(tool, result) -> { content, structuredContent } turns a tool's result into MCP
// content (the policy layer adds session and provenance there). request(method, params)
// sends a request to the client and resolves with its answer (groundwork for sampling
// and elicitation; no tool uses it yet). Plain ES2017 so a host's own engine can run it.
'use strict';

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const REQUEST_TIMEOUT_MS = 120000;

function createServer(opts) {
  const registry = opts.registry;
  const protocols = opts.protocols || PROTOCOLS;
  const out = opts.write;
  const timers = opts.timers || null;
  const state = { client: null, protocol: null, pending: 0, closing: false, nextId: 1, waiting: new Map() };

  function send(msg) { out(JSON.stringify(msg) + '\n'); }
  function reply(id, result) { send({ jsonrpc: '2.0', id: id, result: result }); }
  function error(id, code, message) { send({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code: code, message: message } }); }

  function answer(id, tool, result) {
    const r = opts.decorate ? opts.decorate(tool, result) : { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result };
    return reply(id, Object.assign({ isError: false }, r, { isError: false }));
  }
  // Tool-level failures go back to the model so it can correct the call.
  function failed(id, e) {
    const message = e && (e.toolError || e.usage || e instanceof RangeError) ? e.message : 'internal error: ' + (e && e.message);
    return reply(id, { content: [{ type: 'text', text: message }], isError: true });
  }

  // Server -> client requests, matched to answers by id. A host without timers never
  // gives up waiting.
  function request(method, params) {
    const id = 'lur-' + state.nextId++;
    return new Promise((resolve, reject) => {
      const timer = timers ? timers.set(() => { state.waiting.delete(id); reject(new Error(method + ': the client did not answer in time')); }, REQUEST_TIMEOUT_MS) : null;
      state.waiting.set(id, { resolve: resolve, reject: reject, timer: timer });
      send({ jsonrpc: '2.0', id: id, method: method, params: params || {} });
    });
  }
  function settle(msg) {
    const w = state.waiting.get(msg.id);
    if (!w) return;
    state.waiting.delete(msg.id);
    if (timers && w.timer != null) timers.clear(w.timer);
    if (msg.error) w.reject(Object.assign(new Error(msg.error.message || 'client error'), { code: msg.error.code }));
    else w.resolve(msg.result);
  }

  function idle() { if (state.closing && !state.pending && opts.onIdle) opts.onIdle(); }
  function done() { state.pending--; idle(); }

  function handle(msg) {
    if (msg && msg.jsonrpc === '2.0' && msg.id !== undefined && msg.method === undefined) return settle(msg);   // an answer to us
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return error(msg && msg.id, -32600, 'invalid request');
    const id = msg.id, method = msg.method, params = msg.params || {};
    const isNote = id === undefined;
    switch (method) {
      case 'initialize': {
        const asked = params.protocolVersion;
        state.protocol = protocols.indexOf(asked) >= 0 ? asked : protocols[0];
        state.client = { info: params.clientInfo || null, capabilities: params.capabilities || {} };
        return reply(id, {
          protocolVersion: state.protocol,
          capabilities: { tools: { listChanged: false } },
          serverInfo: opts.info,
          instructions: opts.instructions,
        });
      }
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return;
      case 'ping':
        return reply(id, {});
      case 'tools/list':
        return reply(id, { tools: registry.list() });
      case 'tools/call': {
        const tool = registry.get(params.name);
        if (!tool) return error(id, -32602, 'unknown tool: ' + params.name);
        const raw = params.arguments || {};
        if (typeof raw !== 'object' || Array.isArray(raw)) return error(id, -32602, 'arguments must be an object');
        try {
          const a = registry.prepare(tool, raw);
          const result = tool.run(a);
          // Some tools (web reading) answer later; everything else answers now.
          if (result && typeof result.then === 'function') {
            state.pending++;
            result.then((value) => answer(id, tool, value), (e) => failed(id, e)).then(done, done);
            return;
          }
          return answer(id, tool, result);
        } catch (e) { return failed(id, e); }
      }
      default:
        if (!isNote) error(id, -32601, 'method not found: ' + method);
    }
  }

  // One line of input from the host.
  function feed(line) {
    if (!String(line).trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch (_) { return error(null, -32700, 'parse error'); }
    if (Array.isArray(msg)) return error(null, -32600, 'batches are not supported');
    handle(msg);
  }
  // Input ended: finish what is pending, then onIdle (the host exits there).
  function close() { state.closing = true; idle(); }

  return { handle: handle, feed: feed, close: close, request: request,
    client: () => state.client, protocol: () => state.protocol, pending: () => state.pending };
}

module.exports = { createServer: createServer, PROTOCOLS: PROTOCOLS };
