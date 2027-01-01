import type { User } from '@prisma/client';
import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import { signAccessToken } from '../../middlewares/auth.js';
import {
  generateOpaqueToken,
  generatePrefixedId,
  hashPassword,
  sha256,
  verifyPassword,
} from '../../utils/crypto.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors.js';
import * as authService from './auth.service.js';
import { recordAdminAudit } from '../admin/adminShared.js';

export type PortalAccountRole = 'ADMIN' | 'SUPER_ADMIN';

export interface PortalSessionDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  photoUrl?: string;
  role: PortalAccountRole;
  accountRole: PortalAccountRole;
  zone: string;
  token: string;
  twoFactorEnabled: boolean;
  notificationPrefs: {
    rideAlerts: boolean;
    passAlerts: boolean;
    sosEscalations: boolean;
    substituteEvents: boolean;
  };
  superSecurityPrefs: {
    failedLoginAlerts: boolean;
    roleMutationAlerts: boolean;
    sensitiveActionConfirm: boolean;
  };
  loginHistory: {
    id: string;
    device: string;
    ip: string;
    timestamp: string;
    status: string;
  }[];
  issuedAt: string;
}

function normalizePhoneCanonical(raw: string): string {
  const stripped = raw.trim().replace(/[\s-]/g, '');
  const indian = /^(\+?91)(\d{10})$/.exec(stripped);
  if (indian) return indian[2];
  return stripped.startsWith('+') ? stripped.slice(1) : stripped;
}

async function findAdminUserByIdentifier(identifier: string): Promise<User | null> {
  const prisma = getPrisma();
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) {
    return prisma.user.findFirst({
      where: { email: trimmed.toLowerCase() },
    });
  }
  const canonical = normalizePhoneCanonical(trimmed);
  return prisma.user.findFirst({
    where: {
      OR: [
        { phone: trimmed },
        { phone: canonical },
        { phone: `+91${canonical}` },
      ],
    },
  });
}

function resolvePortalAccountRole(
  user: User,
  preferredRole?: PortalAccountRole
): PortalAccountRole {
  const isSuperCapable =
    user.id === 'admin-1' ||
    user.lastName === 'SUPER_ADMIN' ||
    Boolean(user.email?.toLowerCase().includes('superadmin'));
  if (preferredRole === 'SUPER_ADMIN' && isSuperCapable) {
    return 'SUPER_ADMIN';
  }
  if (preferredRole === 'ADMIN') {
    return 'ADMIN';
  }
  return isSuperCapable ? 'SUPER_ADMIN' : 'ADMIN';
}

function maskResetTarget(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    const prefix = local.slice(0, 2);
    return `${prefix}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
}

async function createAdminSessionAndPortalDto(
  user: User,
  preferredRole?: PortalAccountRole,
  sessionMeta?: { ipAddress?: string; userAgent?: string },
  overrides?: {
    zone?: string;
    twoFactorEnabled?: boolean;
    notificationPrefs?: Partial<PortalSessionDto['notificationPrefs']>;
    superSecurityPrefs?: Partial<PortalSessionDto['superSecurityPrefs']>;
  },
  existingToken?: string
): Promise<PortalSessionDto> {
  const prisma = getPrisma();
  const portalRole = resolvePortalAccountRole(user, preferredRole);

  let token = existingToken;
  if (!token) {
    const sessionId = generatePrefixedId('SES');
    const rawRefresh = generateOpaqueToken(32);
    await prisma.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        sessionRole: 'admin',
        refreshTokenHash: sha256(rawRefresh),
        deviceName: 'Ultra Rapido Admin Portal',
        platform: 'web',
        ipAddress: sessionMeta?.ipAddress ?? null,
        userAgent: sessionMeta?.userAgent ?? null,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    token = signAccessToken({
      userId: user.id,
      role: 'admin',
      email: user.email ?? null,
      phone: user.phone ?? null,
      sessionId,
      captainCode: null,
    });
  }

  const sessions = await prisma.userSession.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  return {
    id: user.id,
    name: user.fullName,
    email: user.email ?? '',
    phone: user.phone ?? '',
    ...(user.avatarUrl ? { photoUrl: user.avatarUrl } : {}),
    role: portalRole,
    accountRole: portalRole,
    zone: overrides?.zone ?? user.adminZone ?? 'All Operations Zones',
    token,
    twoFactorEnabled: overrides?.twoFactorEnabled ?? true,
    notificationPrefs: {
      rideAlerts: overrides?.notificationPrefs?.rideAlerts ?? true,
      passAlerts: overrides?.notificationPrefs?.passAlerts ?? true,
      sosEscalations: overrides?.notificationPrefs?.sosEscalations ?? true,
      substituteEvents: overrides?.notificationPrefs?.substituteEvents ?? true,
    },
    superSecurityPrefs: {
      failedLoginAlerts: overrides?.superSecurityPrefs?.failedLoginAlerts ?? true,
      roleMutationAlerts: overrides?.superSecurityPrefs?.roleMutationAlerts ?? true,
      sensitiveActionConfirm: overrides?.superSecurityPrefs?.sensitiveActionConfirm ?? true,
    },
    loginHistory: sessions.map((s) => ({
      id: s.id,
      device: s.deviceName || s.userAgent || 'Admin Portal Web',
      ip: s.ipAddress || '0.0.0.0',
      timestamp: s.createdAt.toISOString(),
      status: s.revokedAt ? 'revoked' : 'active',
    })),
    issuedAt: new Date().toISOString(),
  };
}

export async function loginAdminPortal(input: {
  identifier: string;
  password: string;
  preferredRole?: PortalAccountRole;
  ipAddress?: string;
  userAgent?: string;
}) {
  const user = await findAdminUserByIdentifier(input.identifier);
  if (!user) {
    await recordAdminAudit({
      actorEmail: input.identifier,
      actorName: 'Unknown Operator',
      actorRole: 'ADMIN',
      eventType: 'Failed Login',
      action: 'Failed admin login attempt',
      target: 'Admin Portal Auth',
      ipOrDevice: input.ipAddress || input.userAgent || 'Admin Portal Web',
      detail: 'Unknown identifier attempted admin portal login.',
    });
    throw new UnauthorizedError('Invalid credentials.', 'INVALID_CREDENTIALS');
  }
  if (user.role !== 'admin') {
    await recordAdminAudit({
      actorUserId: user.id,
      actorEmail: user.email ?? input.identifier,
      actorName: user.fullName,
      actorRole: user.role.toUpperCase(),
      eventType: 'Failed Login',
      action: 'Blocked non-admin portal access',
      target: 'Admin Portal Auth',
      ipOrDevice: input.ipAddress || input.userAgent || 'Admin Portal Web',
      detail: `Blocked non-admin account (${user.role}) from portal sign-in.`,
    });
    throw new ForbiddenError('Administrator privileges are required.', 'FORBIDDEN');
  }
  if (user.accountStatus === 'suspended') {
    throw new ForbiddenError(
      'Your administrator account is suspended. Contact Super Admin.',
      'ACCOUNT_SUSPENDED'
    );
  }
  if (!user.passwordHash) {
    throw new UnauthorizedError('Password login is not configured for this account.', 'PASSWORD_NOT_SET');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    await recordAdminAudit({
      actorUserId: user.id,
      actorEmail: user.email ?? input.identifier,
      actorName: user.fullName,
      actorRole: 'ADMIN',
      eventType: 'Failed Login',
      action: 'Invalid admin password attempt',
      target: 'Admin Portal Auth',
      ipOrDevice: input.ipAddress || input.userAgent || 'Admin Portal Web',
      detail: 'Incorrect password submitted for admin login.',
    });
    throw new UnauthorizedError('Invalid credentials.', 'INVALID_CREDENTIALS');
  }

  const portalSession = await createAdminSessionAndPortalDto(user, input.preferredRole, {
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  await recordAdminAudit({
    actorUserId: user.id,
    actorEmail: portalSession.email,
    actorName: portalSession.name,
    actorRole: portalSession.role,
    eventType: 'Login Success',
    action: `Signed into ${portalSession.role} portal`,
    target: 'Admin Portal Auth',
    ipOrDevice: input.ipAddress || input.userAgent || 'Admin Portal Web',
    detail: `Authenticated as ${portalSession.role} (${portalSession.zone}).`,
  });

  return portalSession;
}

export async function requestAdminForgotPassword(identifier: string) {
  const result = await authService.requestPasswordReset(identifier);
  const devOtpPreview =
    'devOtpCode' in result && typeof result.devOtpCode === 'string'
      ? result.devOtpCode
      : undefined;
  return {
    maskedTarget: maskResetTarget(identifier),
    ...(devOtpPreview ? { devOtpPreview } : {}),
  };
}

export async function verifyAdminResetOtp(input: { identifier: string; otp: string }) {
  const prisma = getPrisma();
  const channel: 'sms' | 'email' = input.identifier.includes('@') ? 'email' : 'sms';
  await authService.verifyOtpChallenge({
    target: input.identifier,
    code: input.otp,
    channel,
    purpose: 'reset',
  });

  const normalizedTarget =
    channel === 'email'
      ? input.identifier.trim().toLowerCase()
      : normalizePhoneCanonical(input.identifier);

  const verifiedRow = await prisma.otpVerification.findFirst({
    where: {
      target: normalizedTarget,
      channel,
      purpose: 'reset',
      status: 'verified',
    },
    orderBy: { verifiedAt: 'desc' },
  });

  if (verifiedRow) {
    await prisma.otpVerification.update({
      where: { id: verifiedRow.id },
      data: { codeHash: sha256(input.otp.trim()) },
    });
  }

  return { verified: true };
}

export async function resetAdminPasswordWithOtp(input: {
  identifier: string;
  otp: string;
  newPassword: string;
}) {
  const prisma = getPrisma();
  const channel: 'sms' | 'email' = input.identifier.includes('@') ? 'email' : 'sms';
  const normalizedTarget =
    channel === 'email'
      ? input.identifier.trim().toLowerCase()
      : normalizePhoneCanonical(input.identifier);

  const preVerified = await prisma.otpVerification.findFirst({
    where: {
      target: normalizedTarget,
      channel,
      purpose: 'reset',
      status: 'verified',
      codeHash: sha256(input.otp.trim()),
      expiresAt: { gt: new Date() },
    },
    orderBy: { verifiedAt: 'desc' },
  });

  if (preVerified) {
    const user = await findAdminUserByIdentifier(input.identifier);
    if (!user) {
      throw new NotFoundError('Account not found.');
    }
    const nextHash = await hashPassword(input.newPassword);
    const activeSessions = await prisma.userSession.findMany({
      where: { userId: user.id, revokedAt: null },
      select: { id: true },
    });

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: nextHash },
      }),
      prisma.otpVerification.update({
        where: { id: preVerified.id },
        data: { status: 'invalidated' },
      }),
      ...activeSessions.map((s) =>
        prisma.userSession.update({
          where: { id: s.id },
          data: { refreshTokenHash: sha256(`revoked:${s.id}:${generateOpaqueToken(16)}`) },
        })
      ),
    ]);
    return { reset: true, message: 'Password updated successfully.' };
  }

  return authService.confirmPasswordReset({
    target: input.identifier,
    code: input.otp,
    newPassword: input.newPassword,
    channel,
  });
}

export async function getAdminPortalProfile(
  userId: string,
  bearerToken: string
): Promise<PortalSessionDto> {
  const user = await getPrisma().user.findUnique({ where: { id: userId } });
  if (!user || user.role !== 'admin') {
    throw new NotFoundError('Admin profile not found.');
  }
  return createAdminSessionAndPortalDto(user, undefined, undefined, undefined, bearerToken);
}

export async function updateAdminPortalProfile(
  userId: string,
  bearerToken: string,
  input: {
    name?: string;
    fullName?: string;
    email?: string;
    phone?: string;
    photoUrl?: string;
    zone?: string;
    twoFactorEnabled?: boolean;
    notificationPrefs?: Partial<PortalSessionDto['notificationPrefs']>;
    superSecurityPrefs?: Partial<PortalSessionDto['superSecurityPrefs']>;
  }
): Promise<PortalSessionDto> {
  const prisma = getPrisma();
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (!existing || existing.role !== 'admin') {
    throw new NotFoundError('Admin profile not found.');
  }

  const nextName = (input.name ?? input.fullName)?.trim();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(nextName ? { fullName: nextName } : {}),
      ...(input.phone ? { phone: normalizePhoneCanonical(input.phone) } : {}),
      ...(input.email ? { email: input.email.trim().toLowerCase() } : {}),
      ...(input.photoUrl !== undefined ? { avatarUrl: input.photoUrl || null } : {}),
      ...(input.zone !== undefined ? { adminZone: input.zone.trim() || null } : {}),
    },
  });

  return createAdminSessionAndPortalDto(
    updated,
    undefined,
    undefined,
    {
      zone: input.zone,
      twoFactorEnabled: input.twoFactorEnabled,
      notificationPrefs: input.notificationPrefs,
      superSecurityPrefs: input.superSecurityPrefs,
    },
    bearerToken
  );
}

export async function signupAdminPortalAccount(input: {
  accountRole: PortalAccountRole;
  name: string;
  email: string;
  phone?: string;
  password: string;
  zone?: string;
  inviteCode?: string;
  requesterRole?: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<PortalSessionDto> {
  const hasAdminAuth = input.requesterRole === 'admin';
  const configuredInvite = env.ADMIN_SIGNUP_INVITE_CODE.trim();
  const hasValidInvite =
    Boolean(configuredInvite) &&
    Boolean(input.inviteCode?.trim()) &&
    input.inviteCode!.trim() === configuredInvite;

  if (!hasAdminAuth && !hasValidInvite) {
    throw new ForbiddenError(
      'Administrator authentication or a valid inviteCode is required to register an admin account.',
      'ADMIN_SIGNUP_FORBIDDEN'
    );
  }

  const prisma = getPrisma();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone ? normalizePhoneCanonical(input.phone) : null;

  const conflict = await prisma.user.findFirst({
    where: {
      OR: [
        { email },
        ...(phone ? [{ phone }] : []),
      ],
    },
  });
  if (conflict) {
    throw new ConflictError('An account with this email or phone already exists.');
  }

  const passwordHash = await hashPassword(input.password);
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    throw new BadRequestError('Name must be at least 2 characters.');
  }

  const created = await prisma.user.create({
    data: {
      id: generatePrefixedId('ADM'),
      fullName: trimmedName,
      firstName: trimmedName.split(/\s+/)[0] || trimmedName,
      lastName: input.accountRole === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : null,
      email,
      phone,
      passwordHash,
      authProvider: 'password',
      role: 'admin',
      adminZone: input.zone?.trim() || (input.accountRole === 'SUPER_ADMIN' ? 'All Cities' : 'Hyderabad'),
      isEmailVerified: true,
      isPhoneVerified: Boolean(phone),
    },
  });

  return createAdminSessionAndPortalDto(
    created,
    input.accountRole,
    { ipAddress: input.ipAddress, userAgent: input.userAgent },
    { zone: input.zone }
  );
}
