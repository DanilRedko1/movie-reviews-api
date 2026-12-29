import { objectId } from '../../src/schemas/common.schema';

describe('objectId', () => {
  it('normalizes an uppercase ID', () => {
    expect(objectId.parse('ABCDEF0123456789ABCDEF01')).toBe('abcdef0123456789abcdef01');
  });

  it.each(['a'.repeat(23), 'a'.repeat(25), 'g'.repeat(24), ''])('rejects %j', (invalid) => {
    expect(objectId.safeParse(invalid).success).toBe(false);
  });
});
