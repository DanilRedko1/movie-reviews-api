import { canModify } from '../../src/services/policy';

describe('canModify', () => {
  it.each([
    [{ id: 'owner', role: 'user' } as const, true],
    [{ id: 'staff', role: 'admin' } as const, true],
    [{ id: 'reader', role: 'user' } as const, false],
  ])('checks ownership and admin access for %j', (actor, allowed) => {
    expect(canModify(actor, 'owner')).toBe(allowed);
  });
});
