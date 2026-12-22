'use strict';

/**
 * Validate and replace req[source] using a zod schema.
 * Usage: router.post('/', validate(schema), handler)
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const parsed = schema.parse(req[source] ?? {});
    if (source === 'query') {
      // Express 5: req.query is a getter; store parsed result separately.
      req.validatedQuery = parsed;
    } else {
      req[source] = parsed;
    }
    next();
  };
}

module.exports = { validate };
