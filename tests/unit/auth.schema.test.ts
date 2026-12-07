import { loginBody, refreshBody, registerBody } from '../../src/schemas/auth.schema';

const valid = { email: 'a@b.co', name: 'Ann', password: 'x'.repeat(8) };

describe('registerBody', () => {
  it('trims and lower-cases the email and trims the name', () => {
    const out = registerBody.parse({ ...valid, email: '  Ann@Example.COM ', name: '  Ann ' });
    expect(out).toMatchObject({ email: 'ann@example.com', name: 'Ann' });
  });

  it('accepts a password of exactly 72 bytes', () => {
    expect(registerBody.safeParse({ ...valid, password: 'x'.repeat(72) }).success).toBe(true);
  });

  it('rejects a password of 73 bytes', () => {
    expect(registerBody.safeParse({ ...valid, password: 'x'.repeat(73) }).success).toBe(false);
  });

  it('rejects a multi-byte password under 72 characters but over 72 bytes', () => {
    const password = 'é'.repeat(40); // 40 characters, 80 bytes
    expect(password.length).toBeLessThan(72);
    expect(registerBody.safeParse({ ...valid, password }).success).toBe(false);
  });

  it('accepts a multi-byte password of exactly 72 bytes', () => {
    expect(registerBody.safeParse({ ...valid, password: 'é'.repeat(36) }).success).toBe(true);
  });

  it('rejects a password under 8 bytes', () => {
    expect(registerBody.safeParse({ ...valid, password: 'x'.repeat(7) }).success).toBe(false);
  });

  it('rejects an invalid email, an empty name and a name over 50 characters', () => {
    expect(registerBody.safeParse({ ...valid, email: 'nope' }).success).toBe(false);
    expect(registerBody.safeParse({ ...valid, name: '   ' }).success).toBe(false);
    expect(registerBody.safeParse({ ...valid, name: 'n'.repeat(51) }).success).toBe(false);
  });

  it('rejects an email over 254 characters', () => {
    expect(registerBody.safeParse({ ...valid, email: `${'a'.repeat(250)}@b.co` }).success).toBe(false);
  });

  it('rejects unknown fields such as role', () => {
    const result = registerBody.safeParse({ ...valid, role: 'admin' });
    expect(result.success).toBe(false);
  });

  it('rejects non-string values', () => {
    expect(registerBody.safeParse({ ...valid, email: { $ne: null } }).success).toBe(false);
  });
});

describe('loginBody', () => {
  it('normalises the email and rejects unknown fields', () => {
    expect(loginBody.parse({ email: ' A@B.co ', password: 'whatever' }).email).toBe('a@b.co');
    expect(loginBody.safeParse({ email: 'a@b.co', password: 'p', extra: 1 }).success).toBe(false);
  });

  it('rejects an empty password and one over 72 bytes', () => {
    expect(loginBody.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
    expect(loginBody.safeParse({ email: 'a@b.co', password: 'x'.repeat(73) }).success).toBe(false);
  });
});

describe('refreshBody', () => {
  it('requires a non-empty refreshToken string and nothing else', () => {
    expect(refreshBody.safeParse({ refreshToken: 'abc' }).success).toBe(true);
    expect(refreshBody.safeParse({ refreshToken: '' }).success).toBe(false);
    expect(refreshBody.safeParse({}).success).toBe(false);
    expect(refreshBody.safeParse({ refreshToken: 'abc', x: 1 }).success).toBe(false);
  });
});
