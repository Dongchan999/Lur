// The core library in one require: reading sources, laying them out, addresses and
// provenance. lib/ modules and the plugins use this; it has no command-line code.
'use strict';
const V = require('./version.js');
const errors = require('./errors.js');
const measure = require('./measure.js');
const source = require('./source.js');
const provenance = require('./provenance.js');
const address = require('./address.js');
const layout = require('./layout.js');
const rv = require('./review.js');

module.exports = {
  // documents
  readSource: source.readSource, readWorkbook: source.readWorkbook, readHwpx: source.readHwpx,
  sourceFromText: source.sourceFromText, typeOf: source.typeOf, kindOf: source.kindOf, docOf: source.docOf,
  // layout
  render: layout.render, outline: layout.outline, query: layout.query, report: layout.report,
  board: layout.board, boardFrom: layout.boardFrom, approxMeasure: measure.approxMeasure,
  // addresses and provenance
  addressOf: address.addressOf, cellAddress: address.cellAddress, parseAddress: address.parseAddress, resolve: address.resolve,
  colName: address.colName, colIndex: address.colIndex, review: rv.review, reviewLine: rv.line,
  provenanceOf: provenance.provenanceOf, provenanceNote: provenance.provenanceNote,
  // errors and names
  usage: errors.usage, fail: errors.fail,
  VERSION: V.VERSION, CLI_VERSION: V.VERSION,
  SCHEMA: V.SCHEMA, OUTLINE_SCHEMA: V.OUTLINE_SCHEMA, RESOLVE_SCHEMA: V.RESOLVE_SCHEMA,
  REPORT_SCHEMA: V.REPORT_SCHEMA, BOARD_SCHEMA: V.BOARD_SCHEMA,
};
