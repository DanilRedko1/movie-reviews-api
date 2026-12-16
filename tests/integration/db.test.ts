import mongoose, { Schema } from 'mongoose';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';

const Probe = mongoose.model('Probe', new Schema({ key: { type: String, unique: true } }));

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('test database helpers', () => {
  it('connects to a database named after the Jest worker', () => {
    expect(mongoose.connection.name).toBe(`test_worker_${process.env.JEST_WORKER_ID}`);
  });

  it('builds the indexes of registered models before connectTestDb returns', async () => {
    await Probe.create({ key: 'a' });
    await expect(Probe.create({ key: 'a' })).rejects.toMatchObject({ code: 11000 });
  });

  it('clearTestDb empties collections but keeps their indexes', async () => {
    await Probe.create({ key: 'a' });
    await clearTestDb();
    expect(await Probe.countDocuments()).toBe(0);
    await Probe.create({ key: 'a' });
    await expect(Probe.create({ key: 'a' })).rejects.toMatchObject({ code: 11000 });
  });
});
