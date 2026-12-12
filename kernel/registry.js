// Tool registry: plugins add tools, the kernel lists and calls them.
// A tool: { name, title, description, inputSchema, annotations, run(args) -> result | Promise }
// Arguments are checked against inputSchema before run() sees them.
'use strict';
const { check, dropNulls } = require('./validate.js');

function createRegistry() {
  const tools = [];
  const byName = new Map();
  function add(tool) {
    if (!tool || typeof tool.name !== 'string' || typeof tool.run !== 'function') throw new Error('a tool needs a name and run()');
    if (byName.has(tool.name)) throw new Error('tool registered twice: ' + tool.name);
    if (!tool.inputSchema || tool.inputSchema.type !== 'object') throw new Error(tool.name + ': inputSchema must be an object schema');
    tools.push(tool); byName.set(tool.name, tool);
    return tool;
  }
  // What tools/list shows: the MCP fields only (run() and plugin flags stay inside).
  const SHOWN = ['name', 'title', 'description', 'inputSchema', 'outputSchema', 'annotations'];
  function list() { return tools.map((t) => { const o = {}; for (const k of SHOWN) if (t[k] !== undefined) o[k] = t[k]; return o; }); }
  function get(name) { return byName.get(name) || null; }
  // Throws an Error with toolError set when the arguments do not fit.
  function prepare(tool, args) {
    const a = dropNulls(tool.inputSchema, args);
    const msg = check(tool.inputSchema, a);
    if (msg) { const e = new Error(msg); e.toolError = true; throw e; }
    return a;
  }
  return { add, list, get, prepare, names: () => tools.map((t) => t.name) };
}

module.exports = { createRegistry };
