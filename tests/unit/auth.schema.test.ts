import { loginBody, refreshBody, registerBody } from '../../src/schemas/auth.schema';

const valid = { email: 'ann@example.com', name: 'Ann', password: 'password1' };
const messages = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((i) => i.message);

describe('registerBody', () => {
  it('rejects role and other unknown keys', () => {
    expect(registerBody.safeParse({ ...valid, role: 'admin' }).success).toBe(false);
  });

  it('trims and lower-cases the email and trims the name', () => {
    const parsed = registerBody.parse({ ...valid, email: '  Ann@Example.COM ', name: '  Ann  ' });
    expect(parsed).toEqual(valid);
  });

  it('rejects an invalid email', () => {
    expect(registerBody.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
  });

  it('rejects an email over 254 characters', () => {
    const email = (length: number) => `${'a'.repeat(length - '@example.com'.length)}@example.com`;
    expect(registerBody.safeParse({ ...valid, email: email(254) }).success).toBe(true);
    const result = registerBody.safeParse({ ...valid, email: email(255) });
    expect(result.error?.issues.map((i) => i.code)).toEqual(['too_big']);
  });

  it.each([
    ['', false],
    ['   ', false],
    ['a', true],
    ['a'.repeat(50), true],
    ['a'.repeat(51), false],
  ])('checks the name %j', (name, ok) => {
    expect(registerBody.safeParse({ ...valid, name }).success).toBe(ok);
  });

  it.each(['a'.repeat(8), 'a'.repeat(72), 'é'.repeat(4)])('accepts the password %s', (password) => {
    expect(registerBody.safeParse({ ...valid, password }).success).toBe(true);
  });

  it('rejects a password under 8 bytes', () => {
    const result = registerBody.safeParse({ ...valid, password: 'a'.repeat(7) });
    expect(messages(result)).toEqual(['Must be at least 8 bytes']);
  });

  it.each(['a'.repeat(73), 'é'.repeat(3) + 'a'.repeat(67)])('rejects a password over 72 bytes: %s', (password) => {
    const result = registerBody.safeParse({ ...valid, password });
    expect(messages(result)).toEqual(['Must be at most 72 bytes']);
  });
});

describe('loginBody', () => {
  it('accepts any non-empty password, without revealing the policy', () => {
    expect(loginBody.safeParse({ email: valid.email, password: 'a' }).success).toBe(true);
    expect(loginBody.safeParse({ email: valid.email, password: '' }).success).toBe(false);
  });

  it('rejects a password over 72 bytes', () => {
    expect(loginBody.safeParse({ email: valid.email, password: 'é'.repeat(37) }).success).toBe(false);
  });

  it('is strict', () => {
    expect(loginBody.safeParse({ email: valid.email, password: 'a', name: 'Ann' }).success).toBe(false);
  });
});

describe('refreshBody', () => {
  it('requires a non-empty string', () => {
    expect(refreshBody.safeParse({ refreshToken: 'x' }).success).toBe(true);
    for (const body of [{}, { refreshToken: '' }, { refreshToken: 1 }, { refreshToken: 'x', extra: 1 }]) {
      expect(refreshBody.safeParse(body).success).toBe(false);
    }
  });
});
