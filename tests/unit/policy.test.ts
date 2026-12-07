import { canModify } from '../../src/services/policy';

describe('canModify', () => {
  const ownerId = '64b0c0ffee0000000000aaaa';

  it('allows the owner', () => {
    expect(canModify({ id: ownerId, role: 'user' }, ownerId)).toBe(true);
  });

  it('refuses another signed-in user', () => {
    expect(canModify({ id: '64b0c0ffee0000000000bbbb', role: 'user' }, ownerId)).toBe(false);
  });

  it('allows an admin who is not the owner', () => {
    expect(canModify({ id: '64b0c0ffee0000000000bbbb', role: 'admin' }, ownerId)).toBe(true);
  });
});
