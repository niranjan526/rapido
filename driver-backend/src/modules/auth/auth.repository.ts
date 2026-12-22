import { getPrisma } from '../../db/prisma.js';

export function normalizeAuthIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  return trimmed.replace(/[\s-]/g, '');
}

export function getPhoneLookupCandidates(rawPhone: string): string[] {
  const cleaned = rawPhone.trim().replace(/[\s-]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  const candidates = new Set<string>();
  if (cleaned) candidates.add(cleaned);
  if (digits) candidates.add(digits);
  if (digits.length === 10) {
    candidates.add(`+91${digits}`);
    candidates.add(`91${digits}`);
  } else if (digits.length === 12 && digits.startsWith('91')) {
    candidates.add(digits.slice(2));
    candidates.add(`+${digits}`);
  }
  return Array.from(candidates);
}

export const authRepository = {
  findUserByIdentifier(identifier: string) {
    const clean = normalizeAuthIdentifier(identifier);
    if (clean.includes('@')) {
      return getPrisma().user.findFirst({
        where: { email: { equals: clean, mode: 'insensitive' } },
        include: { driver: true },
      });
    }
    return getPrisma().user.findFirst({
      where: { phone: { in: getPhoneLookupCandidates(clean) } },
      include: { driver: true },
    });
  },

  findUserByEmailOrPhone(email: string, phone: string) {
    return getPrisma().user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          { phone: { in: getPhoneLookupCandidates(phone) } },
        ],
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
    return getPrisma().user.findFirst({
      where: { phone: { in: getPhoneLookupCandidates(phone) } },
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

  findUserByFirebaseUid(firebaseUid: string) {
    return getPrisma().user.findUnique({
      where: { firebaseUid },
      include: { driver: true },
    });
  },

  findLatestOtp(target: string, channel: string, purpose: string) {
    const normalized = normalizeAuthIdentifier(target);
    return getPrisma().otpVerification.findFirst({
      where: {
        target:
          channel === 'sms'
            ? { in: getPhoneLookupCandidates(normalized) }
            : normalized,
        channel,
        purpose,
        status: 'active',
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  findLatestOtpAnyStatus(target: string, channel: string, purpose: string) {
    const normalized = normalizeAuthIdentifier(target);
    return getPrisma().otpVerification.findFirst({
      where: {
        target:
          channel === 'sms'
            ? { in: getPhoneLookupCandidates(normalized) }
            : normalized,
        channel,
        purpose,
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  countRecentResends(target: string, channel: string, purpose: string, since: Date) {
    const normalized = normalizeAuthIdentifier(target);
    return getPrisma().otpVerification.count({
      where: {
        target:
          channel === 'sms'
            ? { in: getPhoneLookupCandidates(normalized) }
            : normalized,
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
