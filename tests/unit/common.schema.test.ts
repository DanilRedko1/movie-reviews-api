import { objectId } from '../../src/schemas/common.schema';

describe('objectId', () => {
  it('lower-cases an upper-case id so every validated id is canonical', () => {
    expect(objectId.parse('64B0C0FFEE0000000000AAAA')).toBe('64b0c0ffee0000000000aaaa');
  });

  it.each(['a'.repeat(23), 'a'.repeat(25), 'g'.repeat(24), 'not-an-id', ''])('rejects %j', (value) => {
    expect(objectId.safeParse(value).success).toBe(false);
  });
});
