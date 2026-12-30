/**
 * Reusable Express middleware factory for validating req.body using a Zod schema.
 *
 * Example usage in a route file:
 *   router.post('/register', validate(registerSchema), registerUser);
 */
function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body || {});

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));

      return res.status(400).json({
        success: false,
        message: errors[0]?.message || 'Validation failed',
        errors,
      });
    }

    // Replace req.body with the parsed (trimmed/lowercased) data from Zod
    req.body = result.data;
    return next();
  };
}

module.exports = validate;
