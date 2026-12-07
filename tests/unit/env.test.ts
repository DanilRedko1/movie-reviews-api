import { parseEnv } from '../../src/config/env';

const base = {
  MONGODB_URI: 'mongodb://localhost:27017/x',
  ACCESS_TOKEN_SECRET: 'a'.repeat(32),
  REFRESH_TOKEN_SECRET: 'b'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults', () => {
    expect(parseEnv(base)).toEqual({
      ...base,
      NODE_ENV: 'development',
      PORT: 3000,
      ACCESS_TOKEN_TTL: '15m',
      REFRESH_TOKEN_TTL: '7d',
      BCRYPT_ROUNDS: 10,
      AUTH_RATE_LIMIT_MAX: 10,
    });
  });

  it('coerces PORT to a number', () => {
    expect(parseEnv({ ...base, MONGODB_URI: 'mongodb+srv://h/x', PORT: '8080' }).PORT).toBe(8080);
  });

  it('rejects a missing MONGODB_URI and names it', () => {
    expect(() => parseEnv({ ...base, MONGODB_URI: undefined })).toThrow(/MONGODB_URI/);
  });

  it('rejects a MONGODB_URI with the wrong scheme', () => {
    expect(() => parseEnv({ ...base, MONGODB_URI: 'http://x' })).toThrow(/MONGODB_URI/);
  });

  it('rejects a non-numeric PORT and names it', () => {
    expect(() => parseEnv({ ...base, PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => parseEnv({ ...base, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('lists every problem in one error', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(/PORT[\s\S]*MONGODB_URI|MONGODB_URI[\s\S]*PORT/);
  });

  describe('token secrets', () => {
    it('requires both secrets', () => {
      expect(() => parseEnv({ MONGODB_URI: base.MONGODB_URI })).toThrow(/ACCESS_TOKEN_SECRET[\s\S]*REFRESH_TOKEN_SECRET/);
    });

    it('rejects an access secret shorter than 32 characters', () => {
      expect(() => parseEnv({ ...base, ACCESS_TOKEN_SECRET: 'short' })).toThrow(/ACCESS_TOKEN_SECRET/);
    });

    it('rejects a refresh secret shorter than 32 characters', () => {
      expect(() => parseEnv({ ...base, REFRESH_TOKEN_SECRET: 'x'.repeat(31) })).toThrow(/REFRESH_TOKEN_SECRET/);
    });

    it('rejects equal secrets', () => {
      expect(() => parseEnv({ ...base, REFRESH_TOKEN_SECRET: base.ACCESS_TOKEN_SECRET })).toThrow(/must differ/);
    });
  });

  describe('token lifetimes', () => {
    it('accepts a custom TTL', () => {
      const env = parseEnv({ ...base, ACCESS_TOKEN_TTL: '30s', REFRESH_TOKEN_TTL: '12h' });
      expect([env.ACCESS_TOKEN_TTL, env.REFRESH_TOKEN_TTL]).toEqual(['30s', '12h']);
    });

    it.each(['15', 'm', '1 d', '1w', '-5m', '1.5h'])('rejects the TTL %p', (ttl) => {
      expect(() => parseEnv({ ...base, ACCESS_TOKEN_TTL: ttl })).toThrow(/ACCESS_TOKEN_TTL/);
      expect(() => parseEnv({ ...base, REFRESH_TOKEN_TTL: ttl })).toThrow(/REFRESH_TOKEN_TTL/);
    });
  });

  describe('BCRYPT_ROUNDS', () => {
    it('rejects fewer than 10 rounds outside test', () => {
      expect(() => parseEnv({ ...base, BCRYPT_ROUNDS: '4' })).toThrow(/BCRYPT_ROUNDS/);
      expect(() => parseEnv({ ...base, NODE_ENV: 'production', BCRYPT_ROUNDS: '9' })).toThrow(/BCRYPT_ROUNDS/);
    });

    it('allows 4 rounds when NODE_ENV is test', () => {
      expect(parseEnv({ ...base, NODE_ENV: 'test', BCRYPT_ROUNDS: '4' }).BCRYPT_ROUNDS).toBe(4);
    });

    it('rejects values outside 4-15 even in test, and non-integers', () => {
      expect(() => parseEnv({ ...base, NODE_ENV: 'test', BCRYPT_ROUNDS: '3' })).toThrow(/BCRYPT_ROUNDS/);
      expect(() => parseEnv({ ...base, BCRYPT_ROUNDS: '16' })).toThrow(/BCRYPT_ROUNDS/);
      expect(() => parseEnv({ ...base, BCRYPT_ROUNDS: '10.5' })).toThrow(/BCRYPT_ROUNDS/);
    });
  });

  describe('AUTH_RATE_LIMIT_MAX', () => {
    it('coerces to a number', () => {
      expect(parseEnv({ ...base, AUTH_RATE_LIMIT_MAX: '50' }).AUTH_RATE_LIMIT_MAX).toBe(50);
    });

    it('rejects 0 and non-integers', () => {
      expect(() => parseEnv({ ...base, AUTH_RATE_LIMIT_MAX: '0' })).toThrow(/AUTH_RATE_LIMIT_MAX/);
      expect(() => parseEnv({ ...base, AUTH_RATE_LIMIT_MAX: '2.5' })).toThrow(/AUTH_RATE_LIMIT_MAX/);
    });
  });
});
