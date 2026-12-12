// Searching the document folder (lib/search.js). Declared: read.
'use strict';
const Search = require('../lib/search.js');

module.exports = {
  instructions: [[70, 'Use urtzi_search to find which files in the folder mention something before reading them.']],
  tools(ctx) {
    const { files, mark } = ctx;
    const cache = new Map();
    return [{
      name: 'urtzi_search',
      title: 'Search the document folder',
      description: 'Find files under the root whose text contains every word of query (HTML, TXT, SVG, Excel; not Word or PDF). Returns the best files with up to 3 snippets each and an urtzi:// address of the first word, so you can read around it with urtzi_query or cite it. Files the person blocked are skipped; hits in sensitive files mark this session.',
      inputSchema: { type: 'object', required: ['query'], properties: {
        query: { type: 'string', minLength: 1, maxLength: 200 }, limit: { type: 'integer', minimum: 1, maximum: 50 },
      }, additionalProperties: false },
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      run(a) {
        const out = Search.search(files, a, { cache, mark });
        delete out.sensitive;
        return out;
      },
    }];
  },
};
