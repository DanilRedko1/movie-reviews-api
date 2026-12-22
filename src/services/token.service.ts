import { createHash, randomUUID } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';

const ISSUER = 'movie-reviews-api';
const AUDIENCE = 'movie-reviews-client';

type TokenType = 'access' | 'refresh';
type ExpiresIn = SignOptions['expiresIn'];

const config = {
  access: { secret: env.ACCESS_TOKEN_SECRET, ttl: env.ACCESS_TOKEN_TTL },
  refresh: { secret: env.REFRESH_TOKEN_SECRET, ttl: env.REFRESH_TOKEN_TTL },
};

function sign(type: TokenType, userId: string, expiresIn?: ExpiresIn): string {
  const { secret, ttl } = config[type];
  return jwt.sign({ type }, secret, {
    algorithm: 'HS256',
    subject: userId,
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: expiresIn ?? (ttl as ExpiresIn), // format checked by the env schema
    ...(type === 'refresh' && { jwtid: randomUUID() }),
  });
}

const invalidToken = () => new AppError(401, 'UNAUTHENTICATED', 'Invalid token');

function verify(type: TokenType, token: string): { sub: string } {
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, config[type].secret, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
  } catch (err) {
    if (type === 'access' && err instanceof jwt.TokenExpiredError) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Access token has expired');
    }
    throw invalidToken();
  }
  if (typeof payload === 'string' || payload.type !== type || !payload.sub) throw invalidToken();
  return { sub: payload.sub };
}

export const signAccessToken = (userId: string, expiresIn?: ExpiresIn) => sign('access', userId, expiresIn);
export const signRefreshToken = (userId: string, expiresIn?: ExpiresIn) => sign('refresh', userId, expiresIn);
export const verifyAccessToken = (token: string) => verify('access', token);
export const verifyRefreshToken = (token: string) => verify('refresh', token);
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
