import { MongoMemoryServer } from 'mongodb-memory-server';

export default async function globalSetup(): Promise<void> {
  const server = await MongoMemoryServer.create();
  (globalThis as { __MONGO__?: MongoMemoryServer }).__MONGO__ = server;
  // Workers are spawned after this runs and inherit the environment.
  process.env.TEST_MONGO_URI = server.getUri();
}
