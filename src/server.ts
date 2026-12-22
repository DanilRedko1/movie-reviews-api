import { createApp } from './app';
import { env } from './config/env';
import { connectDb, disconnectDb } from './db';

async function main(): Promise<void> {
  await connectDb(env.MONGODB_URI);
  const server = createApp().listen(env.PORT, (err?: Error) => {
    if (err) throw err; // Express also calls this when listening fails, e.g. port in use
    console.log(`Listening on port ${env.PORT}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      disconnectDb()
        .then(() => process.exit(0))
        .catch((err) => {
          console.error(err);
          process.exit(1);
        });
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
