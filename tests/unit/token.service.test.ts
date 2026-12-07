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

const userId = '64b7f0f2a1b2c3d4e5f60718';

function expectAppError(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ status: 401, code });
    return;
  }
  throw new Error('expected an AppError');
}

describe('token service', () => {
  it('round-trips an access token with the documented claims', () => {
    const token = signAccessToken(userId);
    expect(verifyAccessToken(token)).toEqual({ sub: userId });
    const claims = jwt.decode(token, { complete: true })!;
    expect(claims.header.alg).toBe('HS256');
    expect(claims.payload).toMatchObject({
      sub: userId,
      type: 'access',
      iss: 'movie-reviews-api',
      aud: 'movie-reviews-client',
    });
    expect(claims.payload).toHaveProperty('exp');
  });

  it('round-trips a refresh token and gives it a jti', () => {
    const token = signRefreshToken(userId);
    expect(verifyRefreshToken(token)).toEqual({ sub: userId });
    expect(jwt.decode(token)).toMatchObject({ type: 'refresh', jti: expect.any(String) });
  });

  it('issues different refresh tokens for one user in the same second', () => {
    const a = signRefreshToken(userId);
    const b = signRefreshToken(userId);
    expect(a).not.toBe(b);
    expect(hashToken(a)).not.toBe(hashToken(b));
  });

  it('reports an expired access token as TOKEN_EXPIRED', () => {
    expectAppError(() => verifyAccessToken(signAccessToken(userId, -10)), 'TOKEN_EXPIRED');
  });

  it('reports an expired refresh token as UNAUTHENTICATED', () => {
    expectAppError(() => verifyRefreshToken(signRefreshToken(userId, -10)), 'UNAUTHENTICATED');
  });

  it('rejects a token signed with another secret', () => {
    const forged = jwt.sign({ type: 'access' }, 'x'.repeat(40), {
      subject: userId,
      issuer: 'movie-reviews-api',
      audience: 'movie-reviews-client',
      expiresIn: 60,
    });
    expectAppError(() => verifyAccessToken(forged), 'UNAUTHENTICATED');
  });

  it('rejects a refresh token as an access token and the reverse', () => {
    expectAppError(() => verifyAccessToken(signRefreshToken(userId)), 'UNAUTHENTICATED');
    expectAppError(() => verifyRefreshToken(signAccessToken(userId)), 'UNAUTHENTICATED');
  });

  it('rejects a wrong issuer or audience', () => {
    const sign = (opts: jwt.SignOptions) =>
      jwt.sign({ type: 'access' }, env.ACCESS_TOKEN_SECRET, { subject: userId, expiresIn: 60, ...opts });
    const good = { issuer: 'movie-reviews-api', audience: 'movie-reviews-client' };
    expectAppError(() => verifyAccessToken(sign({ ...good, issuer: 'evil' })), 'UNAUTHENTICATED');
    expectAppError(() => verifyAccessToken(sign({ ...good, audience: 'evil' })), 'UNAUTHENTICATED');
  });

  it('rejects an unsigned (alg none) token and garbage', () => {
    const none = jwt.sign({ type: 'access' }, '', { algorithm: 'none', subject: userId });
    expectAppError(() => verifyAccessToken(none), 'UNAUTHENTICATED');
    expectAppError(() => verifyAccessToken('not-a-jwt'), 'UNAUTHENTICATED');
  });

  it('hashToken returns the SHA-256 hex digest', () => {
    expect(hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
