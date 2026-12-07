import { updateRoleBody } from '../../src/schemas/user.schema';

describe('updateRoleBody', () => {
  it.each(['user', 'admin'])('accepts role %s', (role) => {
    expect(updateRoleBody.parse({ role })).toEqual({ role });
  });

  it.each([{}, { role: 'root' }, { role: 'ADMIN' }, { role: '' }, { role: null }, { role: ['admin'] }])(
    'rejects %j',
    (body) => {
      expect(updateRoleBody.safeParse(body).success).toBe(false);
    },
  );

  it('rejects an unknown extra field', () => {
    expect(updateRoleBody.safeParse({ role: 'admin', name: 'x' }).success).toBe(false);
  });
});
