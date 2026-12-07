import mongoose from 'mongoose';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';

const Thing = mongoose.model(
  'Thing',
  new mongoose.Schema({ key: { type: String, unique: true } }),
);

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('test database helpers', () => {
  it('connects', () => {
    expect(mongoose.connection.readyState).toBe(1);
  });

  it('keeps unique indexes after clearTestDb', async () => {
    await Thing.create({ key: 'a' });
    await clearTestDb();
    await Thing.create({ key: 'a' });
    await expect(Thing.create({ key: 'a' })).rejects.toMatchObject({ code: 11000 });
  });

  it('empties collections between tests', async () => {
    expect(await Thing.countDocuments()).toBe(0);
  });
});
