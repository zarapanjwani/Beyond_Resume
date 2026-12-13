import type { RequestHandler } from 'express';
import { z, type ZodTypeAny } from 'zod';
import { AppError } from '../utils/errors.js';

type Schemas = { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny };

/** Turn zod issues into { field: message } (first message per field wins). */
export function zodFields(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    if (!(key in fields)) fields[key] = issue.message;
  }
  return fields;
}

/**
 * Validates body / query / params with zod and replaces them with the parsed
 * (trimmed, coerced, unknown-keys-stripped) values.
 */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, _res, next) => {
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (!result.success) {
        const fields = zodFields(result.error);
        const first = Object.values(fields)[0] ?? 'Invalid request.';
        return next(new AppError('VALIDATION_ERROR', first, { fields }));
      }
      Object.defineProperty(req, part, { value: result.data, writable: true, configurable: true });
    }
    next();
  };
