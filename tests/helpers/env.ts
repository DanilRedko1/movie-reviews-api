// Runs before any app code is imported; never reads .env.
process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.MONGODB_URI = process.env.TEST_MONGO_URI ?? 'mongodb://127.0.0.1:27017/test';
process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-0123456789abcdef0123456789abcdef';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-fedcba9876543210fedcba9876543210';
process.env.BCRYPT_ROUNDS = '4';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
