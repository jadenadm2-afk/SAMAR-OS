'use strict';
const { z } = require('zod');

const SYSTEM_FIELDS = ['id', 'createdAt', 'updatedAt', 'deletedAt', 'createdById'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Convert '' to null so optional form fields can be cleared. */
const emptyToNull = (schema) => z.preprocess((v) => (v === '' ? null : v), schema);

function attributeSchema(attr) {
  const key = attr.type.key || attr.type.constructor.key;
  let s;
  switch (key) {
    case 'STRING':
      s = z.string().trim().max(attr.type._length || 255);
      break;
    case 'TEXT':
      s = z.string().max(50000);
      break;
    case 'INTEGER':
    case 'BIGINT':
      s = z.coerce.number().int();
      break;
    case 'DECIMAL':
      s = z.coerce.number().finite();
      break;
    case 'BOOLEAN':
      s = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);
      break;
    case 'DATEONLY':
      s = z.string().regex(DATE_RE, 'Expected date YYYY-MM-DD');
      break;
    case 'DATE':
      s = z.coerce.date();
      break;
    case 'UUID':
      s = z.string().uuid();
      break;
    case 'JSONB':
      s = z.any();
      break;
    case 'ENUM':
      s = z.enum(attr.type.values);
      break;
    default:
      s = z.any();
  }
  const v = attr.validate || {};
  if ((key === 'INTEGER' || key === 'DECIMAL') && v.min !== undefined) s = s.refine((n) => n >= v.min, `Must be ≥ ${v.min}`);
  if ((key === 'INTEGER' || key === 'DECIMAL') && v.max !== undefined) s = s.refine((n) => n <= v.max, `Must be ≤ ${v.max}`);
  if (key === 'STRING' && v.isEmail) s = s.email();
  return s;
}

/**
 * Build zod create/update schemas from a Sequelize model.
 * @param model Sequelize model
 * @param opts.exclude fields not writable through generic endpoints (workflow-managed)
 * @param opts.overrides { field: zodSchema } custom per-field schemas
 * @param opts.refine (data) => void | throws, extra cross-field validation via superRefine
 */
function buildSchemas(model, { exclude = [], overrides = {}, refine, extraFields = {} } = {}) {
  const shape = {};
  const blocked = new Set([...SYSTEM_FIELDS, ...exclude]);
  Object.entries(model.rawAttributes).forEach(([name, attr]) => {
    if (blocked.has(name) || name.endsWith('Enc') || attr.primaryKey) return;
    let s = overrides[name] || attributeSchema(attr);
    const required = attr.allowNull === false && attr.defaultValue === undefined;
    const hasDefault = attr.allowNull === false && attr.defaultValue !== undefined;
    if (hasDefault) {
      s = z.preprocess((v) => (v === '' || v === null ? undefined : v), s.optional());
    } else if (!required) {
      s = emptyToNull(s.nullable()).optional();
    }
    shape[name] = s;
  });
  Object.assign(shape, extraFields);
  let create = z.object(shape);
  let update = z.object(shape).partial();
  if (refine) {
    create = create.superRefine(refine);
    update = update.superRefine(refine);
  }
  return { create, update };
}

/** Common cross-field rule: endDate must be on/after startDate. */
function dateRange(startKey = 'startDate', endKey = 'endDate') {
  return (data, ctx) => {
    if (data[startKey] && data[endKey] && data[endKey] < data[startKey]) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [endKey], message: 'End date must be on or after start date' });
    }
  };
}

module.exports = { buildSchemas, attributeSchema, dateRange, emptyToNull, DATE_RE };
