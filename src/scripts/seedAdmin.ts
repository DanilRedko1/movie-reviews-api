import { env } from '../config/env';
import { connectDb, disconnectDb } from '../db';
import { registerBody } from '../schemas/auth.schema';
import { ensureAdmin } from '../services/users.service';

const VARIABLES = { email: 'ADMIN_EMAIL', password: 'ADMIN_PASSWORD', name: 'ADMIN_NAME' } as const;

async function main(): Promise<void> {
  const parsed = registerBody.safeParse({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    name: process.env.ADMIN_NAME,
  });
  if (!parsed.success) {
    // Only variable names and rule messages are printed, never the values.
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]) as keyof typeof VARIABLES;
      console.error(`${VARIABLES[key] ?? 'ADMIN_*'} is invalid or missing: ${issue.message}`);
    }
    process.exit(1);
  }

  await connectDb(env.MONGODB_URI);
  try {
    const outcome = await ensureAdmin(parsed.data);
    console.log(`Admin ${outcome}: ${parsed.data.email}`);
  } finally {
    await disconnectDb();
  }
}

main().catch((err: unknown) => {
  console.error('seed:admin failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
