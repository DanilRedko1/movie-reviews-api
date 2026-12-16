import os from 'os';
import mongoose from 'mongoose';

export async function connectTestDb(): Promise<void> {
  const uri = process.env.TEST_MONGO_URI;
  if (!uri) throw new Error('TEST_MONGO_URI missing: globalSetup did not run');
  await mongoose.connect(uri, {
    dbName: `test_worker_${process.env.JEST_WORKER_ID ?? '0'}`,
    serverSelectionTimeoutMS: 3000,
    // The driver loads `os` via dynamic import(), which Jest's CommonJS sandbox rejects; without
    // it the handshake metadata is empty and MongoDB refuses the connection.
    runtimeAdapters: { os },
  });
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
}

// deleteMany (not drop) so indexes survive between tests.
export async function clearTestDb(): Promise<void> {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
}

export async function disconnectTestDb(): Promise<void> {
  await mongoose.disconnect();
}
