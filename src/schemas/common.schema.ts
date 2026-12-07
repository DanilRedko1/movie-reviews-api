import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Must be a 24-character hex id');

export const idParams = z.strictObject({ id: objectId });

export type IdParams = z.infer<typeof idParams>;
