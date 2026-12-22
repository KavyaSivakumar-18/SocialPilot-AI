export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const first = result.error.issues[0];
      return res.status(400).json({
        message: first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Invalid request payload.',
        errors: result.error.issues,
      });
    }
    req.body = result.data;
    next();
  };
}
