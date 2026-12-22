import type { Request, Response } from 'express';
import { authenticate } from '../../src/middleware/authenticate';
import { User } from '../../src/models/user.model';
import { clearTestDb, connectTestDb, disconnectTestDb } from '../helpers/db';
import { authHeaderFor, createUser } from '../helpers/factories';

beforeAll(connectTestDb);
beforeEach(clearTestDb);
afterAll(disconnectTestDb);

describe('authenticate', () => {
  it('sets req.user with the role stored now, not at issue time', async () => {
    const { user } = await createUser();
    const req = { headers: { authorization: authHeaderFor(user) } } as Request;
    await User.updateOne({ _id: user._id }, { role: 'admin' });
    const next = jest.fn();
    await authenticate(req, {} as Response, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({ id: user._id.toString(), role: 'admin' });
  });
});
