import { getPrisma } from '../../db/prisma.js';

export const authRepository = {
  findUserByIdentifier(identifier: string) {
    const clean = identifier.trim().toLowerCase().replace(/[\s-]/g, '');
    return getPrisma().user.findFirst({
      where: {
        OR: [
          { email: { equals: clean, mode: 'insensitive' } },
          { phone: clean },
        ],
      },
      include: { driver: true },
    });
  },

  findUserByEmailOrPhone(email: string, phone: string) {
    return getPrisma().user.findFirst({
      where: {
        OR: [{ email: email.toLowerCase() }, { phone }],
      },
    });
  },

  findUserByEmail(email: string) {
    return getPrisma().user.findUnique({
      where: { email: email.toLowerCase() },
      include: { driver: true },
    });
  },

  findUserByPhone(phone: string) {
    return getPrisma().user.findUnique({
      where: { phone },
      include: { driver: true },
    });
  },

  findUserByGoogleId(googleId: string) {
    return getPrisma().user.findUnique({
      where: { googleId },
      include: { driver: true },
    });
  },

  findUserByAppleId(appleId: string) {
    return getPrisma().user.findUnique({
      where: { appleId },
      include: { driver: true },
    });
  },

  findLatestOtp(target: string, channel: string, purpose: string) {
    return getPrisma().otpVerification.findFirst({
      where: {
        target: target.trim().toLowerCase(),
        channel,
        purpose,
        status: 'active',
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  countRecentResends(target: string, channel: string, purpose: string, since: Date) {
    return getPrisma().otpVerification.count({
      where: {
        target: target.trim().toLowerCase(),
        channel,
        purpose,
        createdAt: { gte: since },
      },
    });
  },

  createSession(data: {
    id: string;
    userId: string;
    refreshTokenHash: string;
    deviceId?: string;
    deviceName?: string;
    platform?: string;
    ipAddress?: string;
    userAgent?: string;
    expiresAt: Date;
  }) {
    return getPrisma().driverSession.create({ data });
  },

  findSessionByRefreshHash(refreshTokenHash: string) {
    return getPrisma().driverSession.findUnique({
      where: { refreshTokenHash },
      include: { user: { include: { driver: true } } },
    });
  },

  listUserSessions(userId: string) {
    return getPrisma().driverSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastActiveAt: 'desc' },
      select: {
        id: true,
        deviceId: true,
        deviceName: true,
        platform: true,
        ipAddress: true,
        lastActiveAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });
  },

  revokeSession(sessionId: string, userId: string) {
    return getPrisma().driverSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  revokeAllSessions(userId: string) {
    return getPrisma().driverSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },
};
