import type { RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';

type Part = 'body' | 'params' | 'query';
type Schemas = Partial<Record<Part, ZodType>>;
type Input = Partial<Record<Part, unknown>>;

// Express 5 makes req.query read-only, so parsed input lives on res.locals.input.
export function validate(schemas: Schemas): RequestHandler {
  return (req, res, next) => {
    try {
      const input: Input = {};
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
  return (res.locals.input as Input | undefined)?.[part] as T;
}
