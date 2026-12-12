// Local schedule (lib/plan.js): the agent may propose and list items. Confirming,
// finishing and cancelling are the person's (bin/lur-cli.js plan).
// Declared: read, write (needs --memory), lease memory.propose.
'use strict';
const Plan = require('../lib/plan.js');

module.exports = {
  instructions: [[80, 'The person\'s local schedule is here too: check urtzi_plan_list, and propose events or tasks (for example dates found in a document) with urtzi_plan_propose; they stay proposed until the person confirms them.']],
  tools(ctx) {
    const { core, memory } = ctx;
    return [
      {
        name: 'urtzi_plan_propose',
        title: 'Propose a schedule item',
        description: 'Propose an event (kind "event": a meeting, appointment, trip) or a task with a due date (kind "task") for the person\'s local schedule. start: "YYYY-MM-DD" (whole day) or "YYYY-MM-DDTHH:MM" in the person\'s local time, or Korean words like "내일 오후 3시" / "다음 주 금요일". remind: minutes before start (default 10 for timed events, 09:00 on the day otherwise). evidence (optional): [{path, address}] when the item comes from a document. The item stays "proposed" until the person confirms it in Urtzi; only confirmed items send reminders. Check urtzi_plan_list first to avoid duplicates.',
        inputSchema: { type: 'object', required: ['title'], properties: {
          kind: { enum: ['event', 'task'] }, title: { type: 'string', maxLength: 200 },
          start: { type: 'string', description: 'Local date or date-time, e.g. 2026-12-03T15:00' }, end: { type: 'string' },
          remind: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 43200 }, maxItems: 5 },
          note: { type: 'string', maxLength: 2000 }, place: { type: 'string', maxLength: 200 },
          evidence: { type: 'array', maxItems: 10, items: { type: 'object', required: ['path', 'address'],
            properties: { path: { type: 'string' }, address: { type: 'string' } } } },
          agent: { type: 'string', maxLength: 80 },
        }, additionalProperties: false },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        run(a) {
          const fields = Object.assign({}, a); delete fields.agent;
          return Plan.add(memory, fields, { by: 'ai', agent: a.agent, readFile: (p) => ctx.sourceOf({ path: p }),
            authorize: (list) => {
              const ok = ctx.allow('memory.propose', list);
              if (!ok.ok && !ok.noRules) throw core.fail('not allowed: ' + ok.reason + '. Proposals need the person\'s memory.propose lease. Tell the person what you wanted to add.');
            } });
        },
      },
      {
        name: 'urtzi_plan_list',
        title: 'List the schedule',
        description: 'Items of the person\'s local schedule (events and tasks), sorted by start, with today\'s and overdue ids. Default statuses: proposed and confirmed (confirmed = the person agreed). Filter by words (query) and dates (from, to: "YYYY-MM-DD" or words like "오늘", "다음 주 월요일"). now is this PC\'s local time.',
        inputSchema: { type: 'object', properties: {
          query: { type: 'string', maxLength: 200 }, from: { type: 'string' }, to: { type: 'string' },
          status: { type: 'array', items: { enum: ['proposed', 'confirmed', 'rejected', 'done', 'cancelled'] } },
          limit: { type: 'integer', minimum: 0, maximum: 500 },
        }, additionalProperties: false },
        annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
        run(a) { return Plan.list(memory, a); },
      },
    ];
  },
};
