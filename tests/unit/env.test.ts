import { parseEnv } from '../../src/config/env';

describe('parseEnv', () => {
  it('applies defaults for NODE_ENV and PORT', () => {
    const env = parseEnv({ MONGODB_URI: 'mongodb://localhost:27017/x' });
    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      MONGODB_URI: 'mongodb://localhost:27017/x',
    });
  });

  it('coerces PORT to a number', () => {
    expect(parseEnv({ MONGODB_URI: 'mongodb+srv://h/x', PORT: '8080' }).PORT).toBe(8080);
  });

  it('rejects a missing MONGODB_URI and names it', () => {
    expect(() => parseEnv({})).toThrow(/MONGODB_URI/);
  });

  it('rejects a MONGODB_URI with the wrong scheme', () => {
    expect(() => parseEnv({ MONGODB_URI: 'http://x' })).toThrow(/MONGODB_URI/);
  });

  it('rejects a non-numeric PORT and names it', () => {
    expect(() => parseEnv({ MONGODB_URI: 'mongodb://h/x', PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => parseEnv({ MONGODB_URI: 'mongodb://h/x', NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('lists every problem in one error', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(/PORT[\s\S]*MONGODB_URI|MONGODB_URI[\s\S]*PORT/);
  });
});
