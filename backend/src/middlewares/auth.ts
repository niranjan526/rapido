import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getPrisma } from '../db/prisma.js';
import type { AppRole, AuthenticatedUser } from '../types/express.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export interface AccessTokenPayload extends AuthenticatedUser {
  type: 'access';
}

export function signAccessToken(user: AuthenticatedUser): string {
  const payload: AccessTokenPayload = {
    ...user,
    type: 'access',
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

async function resolveAuthenticatedUser(token: string): Promise<AuthenticatedUser> {
  let decoded: AccessTokenPayload;
  try {
    decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  } catch {
    throw new UnauthorizedError('Invalid or expired access token.', 'INVALID_ACCESS_TOKEN');
  }

  if (decoded.type !== 'access' || !decoded.userId) {
    throw new UnauthorizedError('Invalid token type.', 'INVALID_ACCESS_TOKEN');
  }

  if (decoded.sessionId) {
    const prisma = getPrisma();
    const session = await prisma.userSession.findUnique({
      where: { id: decoded.sessionId },
    });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedError(
        'Session has been revoked or expired.',
        'SESSION_REVOKED'
      );
    }
  }

  return {
    userId: decoded.userId,
    role: decoded.role,
    email: decoded.email ?? null,
    phone: decoded.phone ?? null,
    sessionId: decoded.sessionId,
    captainCode: decoded.captainCode ?? null,
  };
}

export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new UnauthorizedError('Missing Bearer authorization token.'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  resolveAuthenticatedUser(token)
    .then((user) => {
      req.user = user;
      next();
    })
    .catch((err) => next(err));
}

export function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  resolveAuthenticatedUser(token)
    .then((user) => {
      req.user = user;
      next();
    })
    .catch(() => {
      next();
    });
}

export function requireRole(...roles: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required.');
    }
    if (!roles.includes(req.user.role)) {
      throw new ForbiddenError(`Restricted to ${roles.join(' or ')} accounts.`);
    }
    next();
  };
}
