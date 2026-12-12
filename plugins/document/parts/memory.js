// Local memory (lib/memory.js): the agent may propose, search and check notes.
// Accepting, rejecting, editing and forgetting are the person's (bin/lur-cli.js memory).
// Declared: read, write (the body gives ctx.store only with --memory), lease memory.propose.
'use strict';
const M = require('../lib/memory.js');

module.exports = {
  instructions: [[85, 'Local memory is on: search it with urtzi_memory_search before re-reading documents; save a finding with urtzi_memory_propose, citing urtzi:// addresses you just read. Your notes stay "proposed" until the person accepts them, so say which are unconfirmed.']],
  tools(ctx) {
    const { core, files, memory, cliName, rulesFile } = ctx;
    const readFile = (p) => ctx.sourceOf({ path: p });
    return [
      {
        name: 'urtzi_memory_propose',
        title: 'Propose a note for memory',
        description: 'Save one finding as a proposed note in the person\'s local memory. text: one or two sentences in your own words; topic: a short shared label so related notes group together; evidence: [{path, address}] where address is an urtzi:// address you got from urtzi_outline or urtzi_query on that file just now. Every address must resolve exactly or the note is refused. The person accepts or rejects notes; you cannot.',
        inputSchema: { type: 'object', required: ['text', 'evidence'], properties: {
          text: { type: 'string', maxLength: 2000 }, topic: { type: 'string', maxLength: 60 },
          evidence: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', required: ['path', 'address'],
            properties: { path: { type: 'string', description: 'File under the server root.' }, address: { type: 'string' } } } },
          agent: { type: 'string', maxLength: 80, description: 'Optional name of the agent or task, shown to the person.' },
        }, additionalProperties: false },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        run(a) {
          return M.propose(memory, { text: a.text, topic: a.topic, evidence: a.evidence, agent: a.agent }, {
            by: 'ai', readFile, session: ctx.session(),
            gradeOf: files.graded() ? (f) => files.grade(f) : null,
            // Without a rules file the --memory flag is the person's grant; with one, a live lease is needed.
            authorize: (list) => {
              const ok = ctx.allow('memory.propose', list);
              if (!ok.ok && !ok.noRules) throw core.fail('not allowed: ' + ok.reason + '. Only the person can grant leases (' + cliName + ' rules ' + rulesFile + ' grant memory.propose --for 2h). Tell the person what you wanted to save.');
            },
          });
        },
      },
      {
        name: 'urtzi_memory_search',
        title: 'Search local memory',
        description: 'Find notes in local memory. Every word of query must appear in the note, its topic or its quoted evidence. Default statuses: accepted and proposed (accepted = the person confirmed it). Returns notes with evidence quotes and addresses, counts and the list of topics.',
        inputSchema: { type: 'object', properties: {
          query: { type: 'string', maxLength: 500 }, topic: { type: 'string' },
          status: { type: 'array', items: { enum: ['proposed', 'accepted', 'rejected'] } },
          limit: { type: 'integer', minimum: 0, maximum: 500 },
        }, additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) {
          const out = M.search(memory, a);
          if (out.notes.some((n) => n.grade === 'sensitive')) ctx.mark('sensitive');
          return out;
        },
      },
      {
        name: 'urtzi_memory_check',
        title: 'Check memory evidence',
        description: 'Re-read every cited file and report, per note, whether its evidence still holds (exact) or the source changed since (changed: recheck; for text, candidates with context), or is missing. needsReview lists notes to recheck. Changes nothing and relinks nothing.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run() { return M.check(memory, { readFile }); },
      },
    ];
  },
};
