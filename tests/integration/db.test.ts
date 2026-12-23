import mongoose, { Schema } from 'mongoose';
import { connectDb } from '../../src/db';
import { User } from '../../src/models/user.model';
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

// connect is stubbed: connectDb cannot open a real connection under Jest.
describe('connectDb', () => {
  beforeEach(() => jest.spyOn(mongoose, 'connect').mockResolvedValue(mongoose));
  afterEach(() => jest.restoreAllMocks());

  it('does not resolve before the indexes are built', async () => {
    let finish = () => {};
    const building = new Promise<void>((resolve) => (finish = resolve));
    jest.spyOn(User, 'init').mockReturnValue(building as unknown as ReturnType<typeof User.init>);
    let connected = false;
    const pending = connectDb('mongodb://stub').then(() => (connected = true));
    await new Promise(setImmediate);
    expect(connected).toBe(false);
    finish();
    await pending;
    expect(mongoose.connect).toHaveBeenCalledWith('mongodb://stub');
  });

  it('rejects when an index cannot be built', async () => {
    const error = new Error('index build failed');
    jest.spyOn(User, 'init').mockRejectedValue(error);
    await expect(connectDb('mongodb://stub')).rejects.toBe(error);
  });
});
