import { createHash, randomUUID } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';

type TokenType = 'access' | 'refresh';
type Expiry = NonNullable<SignOptions['expiresIn']>;

const ISSUER = 'movie-reviews-api';
const AUDIENCE = 'movie-reviews-client';

const secrets: Record<TokenType, string> = {
  access: env.ACCESS_TOKEN_SECRET,
  refresh: env.REFRESH_TOKEN_SECRET,
};
const ttls: Record<TokenType, string> = { access: env.ACCESS_TOKEN_TTL, refresh: env.REFRESH_TOKEN_TTL };

function sign(type: TokenType, userId: string, expiresIn?: Expiry): string {
  return jwt.sign({ type }, secrets[type], {
    algorithm: 'HS256',
    subject: userId,
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: expiresIn ?? (ttls[type] as Expiry),
    // A random jti keeps two refresh tokens issued in the same second distinct.
    ...(type === 'refresh' && { jwtid: randomUUID() }),
  });
}

function verify(type: TokenType, token: string): { sub: string } {
  try {
    const payload = jwt.verify(token, secrets[type], {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof payload === 'string' || payload.type !== type || typeof payload.sub !== 'string') {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token');
    }
    return { sub: payload.sub };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (type === 'access' && err instanceof jwt.TokenExpiredError) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Access token has expired');
    }
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid token');
  }
}

export const signAccessToken = (userId: string, expiresIn?: Expiry) => sign('access', userId, expiresIn);
export const signRefreshToken = (userId: string, expiresIn?: Expiry) => sign('refresh', userId, expiresIn);
export const verifyAccessToken = (token: string) => verify('access', token);
export const verifyRefreshToken = (token: string) => verify('refresh', token);

export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');
