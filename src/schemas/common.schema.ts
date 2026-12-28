import { z } from 'zod';

const objectIdPattern = /^[0-9a-f]{24}$/;
const objectIdMessage = 'Must be a 24-character hex id';

export const objectId = z.string().toLowerCase().regex(objectIdPattern, objectIdMessage);
export const canonicalObjectId = z.string().regex(objectIdPattern, objectIdMessage);
export const idParams = z.strictObject({ id: objectId });
export type IdParams = z.infer<typeof idParams>;

// Express query parameters must be single strings before numeric coercion.
export const decimalQueryValue = z.string().regex(/^\d+$/, 'Must contain only digits');
export const paginationQuery = {
  page: decimalQueryValue.pipe(z.coerce.number<string>().int().min(1)).default(1),
  limit: decimalQueryValue.pipe(z.coerce.number<string>().int().min(1).max(100)).default(20),
};

export const paginationFields = {
  page: z.int().min(1),
  limit: z.int().min(1).max(100),
  total: z.int().min(0),
};
