import jwt from 'jsonwebtoken';
import { env } from '../../src/config/env';
import { AppError } from '../../src/errors/AppError';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../src/services/token.service';

const userId = 'a'.repeat(24);
const claims = { subject: userId, issuer: 'movie-reviews-api', audience: 'movie-reviews-client' };

function failure(fn: () => unknown): AppError {
  try {
    fn();
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected the token to be rejected');
}

const invalid = { status: 401, code: 'UNAUTHENTICATED', message: 'Invalid token' };

const forge = (options: jwt.SignOptions, secret = env.ACCESS_TOKEN_SECRET) =>
  jwt.sign({ type: 'access' }, secret, { ...claims, expiresIn: '1m', ...options });

describe('token service', () => {
  it('round-trips an access token', () => {
    expect(verifyAccessToken(signAccessToken(userId))).toEqual({ sub: userId });
  });

  it.each([
    ['access', signAccessToken, 15 * 60],
    ['refresh', signRefreshToken, 7 * 24 * 60 * 60],
  ])('gives the %s token its configured lifetime', (_type, sign, seconds) => {
    const { exp, iat } = jwt.decode(sign(userId)) as jwt.JwtPayload;
    expect(exp! - iat!).toBe(seconds);
  });

  it('round-trips a refresh token', () => {
    expect(verifyRefreshToken(signRefreshToken(userId))).toEqual({ sub: userId });
  });

  it('gives two refresh tokens issued at once different values', () => {
    expect(signRefreshToken(userId)).not.toBe(signRefreshToken(userId));
  });

  it('rejects an access token used as a refresh token', () => {
    expect(failure(() => verifyRefreshToken(signAccessToken(userId)))).toMatchObject(invalid);
  });

  it('rejects a refresh token used as an access token', () => {
    expect(failure(() => verifyAccessToken(signRefreshToken(userId)))).toMatchObject(invalid);
  });

  it('rejects the wrong type even when the secret matches', () => {
    const token = jwt.sign({ type: 'refresh' }, env.ACCESS_TOKEN_SECRET, { ...claims, expiresIn: '1m' });
    expect(failure(() => verifyAccessToken(token))).toMatchObject(invalid);
  });

  it('rejects a token signed with another secret', () => {
    const token = forge({}, 'x'.repeat(40));
    expect(failure(() => verifyAccessToken(token))).toMatchObject(invalid);
  });

  it('rejects an unsigned token', () => {
    const token = jwt.sign({ type: 'access' }, null, { ...claims, expiresIn: '1m', algorithm: 'none' });
    expect(failure(() => verifyAccessToken(token))).toMatchObject(invalid);
  });

  it('rejects HS512', () => {
    const token = forge({ algorithm: 'HS512' });
    expect(failure(() => verifyAccessToken(token))).toMatchObject(invalid);
  });

  it.each([{ issuer: 'someone-else' }, { audience: 'someone-else' }])('rejects %o', (wrong) => {
    expect(failure(() => verifyAccessToken(forge(wrong)))).toMatchObject(invalid);
  });

  it('reports an expired access token', () => {
    expect(failure(() => verifyAccessToken(signAccessToken(userId, '-1s')))).toMatchObject({
      status: 401,
      code: 'TOKEN_EXPIRED',
      message: 'Access token has expired',
    });
  });

  it('treats an expired refresh token as invalid', () => {
    expect(failure(() => verifyRefreshToken(signRefreshToken(userId, '-1s')))).toMatchObject(invalid);
  });

  it('hashes a token to a stable 64-character hex digest', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
  });
});
