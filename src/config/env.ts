import { z } from 'zod';

const secret = z.string({ error: 'is required' }).min(32, 'must be at least 32 characters');
const ttl = (fallback: string) =>
  z.string().regex(/^\d+(ms|s|m|h|d)$/, 'must look like 15m, 7d, 30s').default(fallback);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    MONGODB_URI: z
      .string({ error: 'is required' })
      .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
    ACCESS_TOKEN_SECRET: secret,
    REFRESH_TOKEN_SECRET: secret,
    ACCESS_TOKEN_TTL: ttl('15m'),
    REFRESH_TOKEN_TTL: ttl('7d'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  })
  .check((ctx) => {
    const { value } = ctx;
    if (value.ACCESS_TOKEN_SECRET === value.REFRESH_TOKEN_SECRET) {
      ctx.issues.push({
        code: 'custom',
        input: value,
        path: ['REFRESH_TOKEN_SECRET'],
        message: 'must differ from ACCESS_TOKEN_SECRET',
      });
    }
    if (value.NODE_ENV !== 'test' && value.BCRYPT_ROUNDS < 10) {
      ctx.issues.push({
        code: 'custom',
        input: value,
        path: ['BCRYPT_ROUNDS'],
        message: 'must be at least 10 outside the test environment',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
}

export const env = parseEnv(process.env);
