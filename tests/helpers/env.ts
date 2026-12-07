// Runs before any app code is imported; never reads .env.
process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.MONGODB_URI = process.env.TEST_MONGO_URI ?? 'mongodb://127.0.0.1:27017/test';
