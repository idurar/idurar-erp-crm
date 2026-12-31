// Turns untrusted query-string parameters into safe MongoDB conditions. Field names are only
// accepted when they exist in the model's schema, so operators ($where, $or...) and unknown
// paths never reach the database, and search terms are always matched literally.

// Fields the API controls itself: filtering on them would defeat the soft-delete guard.
const PROTECTED_FIELDS = new Set(['removed', '__v']);

const REGEX_TYPES = new Set(['String', 'Mixed']);

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildSearchRegExp = (q: unknown) => new RegExp(escapeRegExp(String(q ?? '')), 'i');

const isBlank = (q: unknown) => String(q ?? '').trim() === '';

// Finds a schema path by name, following dots into sub-documents (`items.itemName`).
const findSchemaPath = (schema: any, field: string): any => {
  if (Object.prototype.hasOwnProperty.call(schema.paths, field)) return schema.paths[field];

  for (let dot = field.indexOf('.'); dot !== -1; dot = field.indexOf('.', dot + 1)) {
    const parent = field.slice(0, dot);
    if (Object.prototype.hasOwnProperty.call(schema.paths, parent) && schema.paths[parent].schema) {
      return findSchemaPath(schema.paths[parent].schema, field.slice(dot + 1));
    }
  }
  return undefined;
};

const isQueryableField = (Model: any, field: unknown): field is string =>
  typeof field === 'string' &&
  !PROTECTED_FIELDS.has(field) &&
  findSchemaPath(Model.schema, field) !== undefined;

const parseFields = (fields: unknown): string[] =>
  fields
    ? String(fields)
        .split(',')
        .map((field) => field.trim())
        .filter(Boolean)
    : [];

// `filter` + `equal` -> `{ field: value }`; `{}` when not requested, `null` when not allowed.
const buildFilterCondition = (
  Model: any,
  filter: unknown,
  equal: unknown
): Record<string, unknown> | null => {
  if (!filter || equal === undefined) return {};
  if (!isQueryableField(Model, filter) || typeof equal === 'object') return null;
  return { [filter]: equal };
};

// One condition per searchable field: text is matched literally, numbers exactly.
const buildSearchConditions = (
  Model: any,
  fields: string[],
  q: unknown
): Array<Record<string, unknown>> => {
  const conditions: Array<Record<string, unknown>> = [];

  for (const field of fields) {
    if (!isQueryableField(Model, field)) continue;
    const path = findSchemaPath(Model.schema, field);
    const type = path.instance === 'Array' ? path.caster?.instance : path.instance;

    if (REGEX_TYPES.has(type)) {
      conditions.push({ [field]: { $regex: buildSearchRegExp(q) } });
    } else if (type === 'Number' && !isBlank(q) && Number.isFinite(Number(q))) {
      conditions.push({ [field]: Number(q) });
    }
  }
  return conditions;
};

// Matches any of the conditions, and nothing at all when there are none.
const matchAny = (conditions: Array<Record<string, unknown>>): Record<string, unknown> =>
  conditions.length > 0 ? { $or: conditions } : { _id: { $in: [] } };

// Search part of a list query: without fields or a search term the list is not narrowed.
const buildListSearch = (Model: any, fields: string[], q: unknown): Record<string, unknown> =>
  fields.length === 0 || isBlank(q) ? {} : matchAny(buildSearchConditions(Model, fields, q));

const buildSort = (
  Model: any,
  sortBy: unknown,
  sortValue: unknown,
  defaultField: string,
  extraFields: string[] = []
): Record<string, 1 | -1> => {
  const allowed =
    isQueryableField(Model, sortBy) || (typeof sortBy === 'string' && extraFields.includes(sortBy));
  const field = allowed ? (sortBy as string) : defaultField;
  const direction = ['1', 'asc', 'ascending'].includes(String(sortValue)) ? 1 : -1;
  return { [field]: direction };
};

module.exports = {
  buildSearchRegExp,
  isBlank,
  parseFields,
  buildFilterCondition,
  buildSearchConditions,
  matchAny,
  buildListSearch,
  buildSort,
};

export {};
