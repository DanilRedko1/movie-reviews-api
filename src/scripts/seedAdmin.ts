import { env } from '../config/env';
import { connectDb, disconnectDb } from '../db';
import { registerBody } from '../schemas/auth.schema';
import { ensureAdmin } from '../services/users.service';

// Sets the exit code instead of exiting, so the connection still gets closed.
function fail(err: unknown): void {
  console.error(`seed:admin failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}

async function main(): Promise<void> {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name } = process.env;
  const parsed = registerBody.safeParse({ email, password, name });
  if (!parsed.success) {
    // Variable names and rules only: the values must never reach the output.
    const lines = parsed.error.issues.map((i) => `  - ADMIN_${String(i.path[0]).toUpperCase()}: ${i.message}`);
    throw new Error(`invalid admin settings\n${lines.join('\n')}`);
  }
  try {
    await connectDb(env.MONGODB_URI);
    console.log(`Admin ${await ensureAdmin(parsed.data)}: ${parsed.data.email}`);
  } finally {
    await disconnectDb().catch(fail); // reported here, so it cannot replace an earlier error
  }
}

main().catch(fail);
