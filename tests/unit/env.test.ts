import { parseEnv } from '../../src/config/env';

const valid = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/x',
  ACCESS_TOKEN_SECRET: 'a'.repeat(32),
  REFRESH_TOKEN_SECRET: 'b'.repeat(32),
};

describe('parseEnv', () => {
  it('parses a minimal valid environment and applies defaults', () => {
    expect(parseEnv(valid)).toEqual({
      ...valid,
      NODE_ENV: 'development',
      PORT: 3000,
      ACCESS_TOKEN_TTL: '15m',
      REFRESH_TOKEN_TTL: '7d',
      BCRYPT_ROUNDS: 10,
      AUTH_RATE_LIMIT_MAX: 10,
    });
  });

  it('names MONGODB_URI when it is missing', () => {
    const { MONGODB_URI: _omit, ...rest } = valid;
    void _omit;
    expect(() => parseEnv(rest)).toThrow(/MONGODB_URI/);
  });

  it('requires MONGODB_URI to start with mongodb:// or mongodb+srv://', () => {
    expect(() => parseEnv({ ...valid, MONGODB_URI: 'http://x' })).toThrow(
      /must start with mongodb:\/\/ or mongodb\+srv:\/\//,
    );
    expect(parseEnv({ ...valid, MONGODB_URI: 'mongodb+srv://h/db' }).MONGODB_URI).toBe('mongodb+srv://h/db');
  });

  it('accepts only development, test or production for NODE_ENV', () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
    for (const v of ['development', 'production']) {
      expect(parseEnv({ ...valid, NODE_ENV: v }).NODE_ENV).toBe(v);
    }
    expect(parseEnv({ ...valid, NODE_ENV: 'test', BCRYPT_ROUNDS: '4' }).NODE_ENV).toBe('test');
  });

  it('coerces PORT to an integer from 1 to 65535', () => {
    expect(parseEnv({ ...valid, PORT: '8080' }).PORT).toBe(8080);
    for (const p of ['0', '65536', '1.5', 'abc']) {
      expect(() => parseEnv({ ...valid, PORT: p })).toThrow(/PORT/);
    }
  });

  it('reports all problems at once in one error', () => {
    let message = '';
    try {
      parseEnv({ PORT: '0' });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/^Invalid environment configuration:/);
    for (const name of ['PORT', 'MONGODB_URI', 'ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET']) {
      expect(message).toContain(name);
    }
  });

  describe('token secrets', () => {
    it('requires both', () => {
      expect(() => parseEnv({ MONGODB_URI: valid.MONGODB_URI })).toThrow(/ACCESS_TOKEN_SECRET/);
      expect(() => parseEnv({ MONGODB_URI: valid.MONGODB_URI })).toThrow(/REFRESH_TOKEN_SECRET/);
    });

    it('requires at least 32 characters each', () => {
      expect(() => parseEnv({ ...valid, ACCESS_TOKEN_SECRET: 'short' })).toThrow(
        /ACCESS_TOKEN_SECRET: must be at least 32 characters/,
      );
      expect(() => parseEnv({ ...valid, REFRESH_TOKEN_SECRET: 'short' })).toThrow(
        /REFRESH_TOKEN_SECRET: must be at least 32 characters/,
      );
    });

    it('requires them to differ, reporting on REFRESH_TOKEN_SECRET', () => {
      expect(() => parseEnv({ ...valid, REFRESH_TOKEN_SECRET: valid.ACCESS_TOKEN_SECRET })).toThrow(
        /REFRESH_TOKEN_SECRET: must differ from ACCESS_TOKEN_SECRET/,
      );
    });

    it('accepts a valid pair', () => {
      const env = parseEnv(valid);
      expect(env.ACCESS_TOKEN_SECRET).toBe(valid.ACCESS_TOKEN_SECRET);
      expect(env.REFRESH_TOKEN_SECRET).toBe(valid.REFRESH_TOKEN_SECRET);
    });
  });

  describe('token TTLs', () => {
    it.each(['15m', '7d', '30s', '500ms'])('accepts %s', (ttl) => {
      const env = parseEnv({ ...valid, ACCESS_TOKEN_TTL: ttl, REFRESH_TOKEN_TTL: ttl });
      expect(env.ACCESS_TOKEN_TTL).toBe(ttl);
      expect(env.REFRESH_TOKEN_TTL).toBe(ttl);
    });

    it.each(['15', '1w'])('rejects %s', (ttl) => {
      expect(() => parseEnv({ ...valid, ACCESS_TOKEN_TTL: ttl })).toThrow(/ACCESS_TOKEN_TTL: must look like 15m, 7d, 30s/);
      expect(() => parseEnv({ ...valid, REFRESH_TOKEN_TTL: ttl })).toThrow(/REFRESH_TOKEN_TTL/);
    });
  });

  describe('BCRYPT_ROUNDS', () => {
    it('must be within 4 to 15', () => {
      expect(() => parseEnv({ ...valid, NODE_ENV: 'test', BCRYPT_ROUNDS: '3' })).toThrow(/BCRYPT_ROUNDS/);
      expect(() => parseEnv({ ...valid, BCRYPT_ROUNDS: '16' })).toThrow(/BCRYPT_ROUNDS/);
      expect(parseEnv({ ...valid, BCRYPT_ROUNDS: '15' }).BCRYPT_ROUNDS).toBe(15);
    });

    it('below 10 fails outside the test environment', () => {
      expect(() => parseEnv({ ...valid, BCRYPT_ROUNDS: '9' })).toThrow(
        /BCRYPT_ROUNDS: must be at least 10 outside the test environment/,
      );
      expect(() => parseEnv({ ...valid, NODE_ENV: 'production', BCRYPT_ROUNDS: '4' })).toThrow(/BCRYPT_ROUNDS/);
    });

    it('4 passes in test', () => {
      expect(parseEnv({ ...valid, NODE_ENV: 'test', BCRYPT_ROUNDS: '4' }).BCRYPT_ROUNDS).toBe(4);
    });
  });

  describe('AUTH_RATE_LIMIT_MAX', () => {
    it('defaults to 10', () => {
      expect(parseEnv(valid).AUTH_RATE_LIMIT_MAX).toBe(10);
    });

    it('must be at least 1', () => {
      expect(() => parseEnv({ ...valid, AUTH_RATE_LIMIT_MAX: '0' })).toThrow(/AUTH_RATE_LIMIT_MAX/);
      expect(parseEnv({ ...valid, AUTH_RATE_LIMIT_MAX: '1' }).AUTH_RATE_LIMIT_MAX).toBe(1);
    });
  });
});
