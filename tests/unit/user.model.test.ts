import { User } from '../../src/models/user.model';

const build = (fields: object) => new User({ email: 'ann@example.com', name: 'Ann', passwordHash: 'x', ...fields });

describe('User model', () => {
  it('counts the name length in characters, not UTF-16 units', async () => {
    await expect(build({ name: '😀'.repeat(50) }).validate()).resolves.toBeUndefined();
    await expect(build({ name: '😀'.repeat(51) }).validate()).rejects.toMatchObject({
      errors: { name: { message: 'Must be at most 50 characters' } },
    });
  });

  it('lower-cases and trims the email', () => {
    expect(build({ email: '  Ann@Example.COM ' }).email).toBe('ann@example.com');
  });

  it('rejects an unknown role', async () => {
    await expect(build({ role: 'root' }).validate()).rejects.toMatchObject({ errors: { role: { kind: 'enum' } } });
  });

  it('rejects an empty name', async () => {
    await expect(build({ name: '' }).validate()).rejects.toMatchObject({ errors: { name: { kind: 'required' } } });
  });
});
