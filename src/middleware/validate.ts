import type { RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';

type Part = 'body' | 'params' | 'query';

// Parsed input lives on res.locals because Express 5 makes req.query read-only.
export function validate(schemas: Partial<Record<Part, ZodType>>): RequestHandler {
  return (req, res, next) => {
    try {
      const input: Partial<Record<Part, unknown>> = {};
      for (const part of ['body', 'params', 'query'] as const) {
        const schema = schemas[part];
        if (schema) input[part] = schema.parse(req[part]);
      }
      res.locals.input = input;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function getInput<T>(res: Response, part: Part): T {
  return res.locals.input[part] as T;
}
