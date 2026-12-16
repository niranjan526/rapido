import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getPrisma } from '../db/prisma.js';
import type { AppRole, AuthenticatedUser } from '../types/express.d.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

interface AccessTokenPayload extends AuthenticatedUser {
  type: 'access';
}

export function signAccessToken(payload: AuthenticatedUser): string {
  return jwt.sign({ ...payload, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AuthenticatedUser {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (!decoded || decoded.type !== 'access' || !decoded.userId || !decoded.sessionId) {
    throw new UnauthorizedError('Invalid access token.');
  }
  return {
    userId: decoded.userId,
    role: decoded.role,
    email: decoded.email,
    phone: decoded.phone,
    sessionId: decoded.sessionId,
    captainCode: decoded.captainCode ?? null,
  };
}

async function resolveAuthenticatedUser(header: string): Promise<AuthenticatedUser> {
  if (!header.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing or malformed Authorization header.');
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    throw new UnauthorizedError('Access token is required.');
  }

  let claims: AuthenticatedUser;
  try {
    claims = verifyAccessToken(token);
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Invalid or expired access token.');
  }

  const session = await getPrisma().driverSession.findUnique({
    where: { id: claims.sessionId },
    select: { id: true, revokedAt: true, expiresAt: true },
  });

  if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
    throw new UnauthorizedError('Session has expired or been revoked.');
  }

  return claims;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header) {
    next(new UnauthorizedError('Authentication required.'));
    return;
  }
  resolveAuthenticatedUser(header)
    .then((user) => {
      req.user = user;
      next();
    })
    .catch(next);
}

export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header) {
    next();
    return;
  }
  resolveAuthenticatedUser(header)
    .then((user) => {
      req.user = user;
      next();
    })
    .catch(next);
}

export function requireRole(...roles: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    if (!roles.includes(req.user.role)) {
      throw new ForbiddenError(
        `Role '${req.user.role}' is not authorized to access this endpoint.`
      );
    }
    next();
  };
}
