// A small JSON Schema checker for tool arguments: the subset Lur's own tool schemas use.
//   type (object, array, string, number, integer, boolean), enum, required, properties,
//   additionalProperties: false, items, minimum, maximum, exclusiveMinimum, minLength,
//   maxLength, minItems, maxItems
// check(schema, value) returns null when the value fits, else a message naming the field.
// Plain ES2017 on purpose (no ?. or ??), so the same file can run on a host's own engine.
'use strict';

function typeName(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}
function fitsType(type, v) {
  const t = typeName(v);
  if (type === 'number') return t === 'number' || t === 'integer';
  if (type === 'integer') return t === 'integer';
  return t === type;
}

function check(schema, value, where) {
  where = where || 'arguments';
  if (!schema || typeof schema !== 'object') return null;
  if (schema.type && !fitsType(schema.type, value)) return where + ' must be ' + (schema.type === 'integer' ? 'an integer' : schema.type === 'array' || schema.type === 'object' ? 'an ' + schema.type : 'a ' + schema.type);
  if (schema.enum && !schema.enum.includes(value)) return where + ' must be one of ' + schema.enum.map((e) => JSON.stringify(e)).join(', ');
  const t = typeName(value);
  if (t === 'number' || t === 'integer') {
    if (schema.minimum != null && value < schema.minimum) return where + ' must be >= ' + schema.minimum;
    if (schema.maximum != null && value > schema.maximum) return where + ' must be <= ' + schema.maximum;
    if (schema.exclusiveMinimum != null && !(value > schema.exclusiveMinimum)) return where + ' must be > ' + schema.exclusiveMinimum;
    if (!Number.isFinite(value)) return where + ' must be a finite number';
  }
  if (t === 'string') {
    if (schema.minLength != null && value.length < schema.minLength) return where + ' must have at least ' + schema.minLength + ' characters';
    if (schema.maxLength != null && value.length > schema.maxLength) return where + ' must have at most ' + schema.maxLength + ' characters';
  }
  if (t === 'array') {
    if (schema.minItems != null && value.length < schema.minItems) return where + ' must have at least ' + schema.minItems + ' items';
    if (schema.maxItems != null && value.length > schema.maxItems) return where + ' must have at most ' + schema.maxItems + ' items';
    if (schema.items) for (let i = 0; i < value.length; i++) { const m = check(schema.items, value[i], where + '[' + i + ']'); if (m) return m; }
  }
  if (t === 'object') {
    const props = schema.properties || {};
    for (const k of schema.required || []) if (value[k] === undefined) return (where === 'arguments' ? '' : where + '.') + k + ' is required';
    if (schema.additionalProperties === false) {
      const extra = Object.keys(value).filter((k) => !Object.prototype.hasOwnProperty.call(props, k));
      if (extra.length) return where === 'arguments' ? 'unknown argument: ' + extra.join(', ') : where + ' has unknown field: ' + extra.join(', ');
    }
    for (const k of Object.keys(props)) {
      if (value[k] === undefined) continue;
      const m = check(props[k], value[k], where === 'arguments' ? k : where + '.' + k);
      if (m) return m;
    }
  }
  return null;
}

// Optional arguments given as null count as not given (as Lur's tools always treated them).
function dropNulls(schema, args) {
  const out = {}, required = (schema && schema.required) || [];
  for (const k of Object.keys(args)) if (args[k] !== null || required.includes(k)) out[k] = args[k];
  return out;
}

module.exports = { check, dropNulls };
