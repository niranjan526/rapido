import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import { emitToDriver, emitToUser } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { BadRequestError } from '../../utils/errors.js';

const EXPO_PUSH_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_PUSH_TOKEN_REGEX = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;
const MAX_EXPO_BATCH_SIZE = 100;

export type PushRoleScope = 'customer' | 'captain' | 'admin';

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  sound?: 'default' | null;
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
  ttl?: number;
  data?: Record<string, unknown>;
}

export interface ExpoPushTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
}

export interface PushDispatchResult {
  attempted: number;
  sentCount: number;
  failedCount: number;
  deactivatedTokens: string[];
  skippedReason?: string;
}

type PushTransportFn = (messages: ExpoPushMessage[]) => Promise<ExpoPushTicket[]>;

let customPushTransport: PushTransportFn | null = null;
const recordedTestDispatches: Array<{
  userId: string;
  roleScope: PushRoleScope;
  kind: string;
  title: string;
  body: string;
  tokens: string[];
  data?: Record<string, unknown>;
}> = [];

export function setPushTransportForTest(transport: PushTransportFn | null): void {
  customPushTransport = transport;
}

export function getRecordedTestPushDispatches() {
  return recordedTestDispatches;
}

export function clearRecordedTestPushDispatches(): void {
  recordedTestDispatches.length = 0;
}

export function isValidExpoPushToken(token: string): boolean {
  return EXPO_PUSH_TOKEN_REGEX.test(token.trim());
}

export function resolveNotificationChannelId(kind: string, roleScope: PushRoleScope): string {
  const k = kind.toLowerCase();
  if (k === 'sos' || k === 'safety') {
    return 'safety-alerts';
  }
  if (k === 'ride_request' && roleScope === 'captain') {
    return 'captain-requests';
  }
  if (
    k === 'ride_request' ||
    k === 'ride_accepted' ||
    k === 'ride_status' ||
    k === 'ride_arrived' ||
    k === 'ride_started' ||
    k === 'ride_completed' ||
    k === 'cancellation'
  ) {
    return 'ride-updates';
  }
  return 'default';
}

function shouldSendPushByPrefs(
  kind: string,
  prefsRaw: unknown
): boolean {
  const k = kind.toLowerCase();
  // Critical safety, KYC, and security alerts always bypass mute toggles
  if (k === 'sos' || k === 'safety' || k === 'account_status' || k === 'document_expiry') {
    return true;
  }

  if (!prefsRaw || typeof prefsRaw !== 'object') {
    return true;
  }

  const prefs = prefsRaw as Record<string, unknown>;
  if (prefs.pushNotifications === false || prefs.channelPush === false) {
    return false;
  }
  if (k === 'promo' && prefs.promoOffers === false) {
    return false;
  }
  if (
    (k === 'payment' || k === 'wallet' || k === 'earnings') &&
    (prefs.walletAlerts === false || prefs.walletUpdates === false || prefs.paymentUpdates === false)
  ) {
    return false;
  }
  if (
    (k === 'ride_request' ||
      k === 'ride_accepted' ||
      k === 'ride_status' ||
      k === 'ride_arrived' ||
      k === 'ride_started' ||
      k === 'ride_completed' ||
      k === 'cancellation') &&
    prefs.rideUpdates === false
  ) {
    return false;
  }
  return true;
}

async function sendExpoPushChunks(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> {
  if (messages.length === 0) return [];

  if (customPushTransport) {
    return customPushTransport(messages);
  }

  if (env.NODE_ENV === 'test' || process.env.VITEST === 'true') {
    return messages.map((_m, idx) => ({ status: 'ok', id: `test-ticket-${Date.now()}-${idx}` }));
  }

  const allTickets: ExpoPushTicket[] = [];
  for (let i = 0; i < messages.length; i += MAX_EXPO_BATCH_SIZE) {
    const chunk = messages.slice(i, i + MAX_EXPO_BATCH_SIZE);
    const res = await fetch(EXPO_PUSH_SEND_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(chunk),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Expo Push API responded with HTTP ${res.status}: ${errText}`);
    }

    const json = (await res.json()) as { data?: ExpoPushTicket[] };
    if (Array.isArray(json.data)) {
      allTickets.push(...json.data);
    }
  }
  return allTickets;
}

export async function registerPushDeviceToken(
  userId: string,
  input: {
    expoPushToken: string;
    devicePushToken?: string | null;
    roleScope?: PushRoleScope;
    platform: 'android' | 'ios' | 'web';
    deviceName?: string | null;
    appVersion?: string | null;
  }
) {
  const token = input.expoPushToken.trim();
  if (!isValidExpoPushToken(token)) {
    throw new BadRequestError(
      'Invalid Expo push token format. Expected ExponentPushToken[...] or ExpoPushToken[...].',
      undefined,
      'INVALID_PUSH_TOKEN'
    );
  }

  const prisma = getPrisma();
  const now = new Date();
  const roleScope: PushRoleScope = input.roleScope ?? 'customer';

  const existing = await prisma.pushDeviceToken.findUnique({
    where: { expoPushToken: token },
  });

  if (existing) {
    return prisma.pushDeviceToken.update({
      where: { id: existing.id },
      data: {
        userId,
        roleScope,
        platform: input.platform,
        ...(input.devicePushToken !== undefined
          ? { devicePushToken: input.devicePushToken ?? null }
          : {}),
        ...(input.deviceName !== undefined ? { deviceName: input.deviceName ?? null } : {}),
        ...(input.appVersion !== undefined ? { appVersion: input.appVersion ?? null } : {}),
        isActive: true,
        lastSeenAt: now,
      },
    });
  }

  return prisma.pushDeviceToken.create({
    data: {
      id: generatePrefixedId('PDT'),
      userId,
      roleScope,
      expoPushToken: token,
      devicePushToken: input.devicePushToken ?? null,
      platform: input.platform,
      deviceName: input.deviceName ?? null,
      appVersion: input.appVersion ?? null,
      isActive: true,
      lastSeenAt: now,
    },
  });
}

export async function unregisterPushDeviceToken(
  userId: string,
  expoPushToken?: string
): Promise<{ deactivatedCount: number }> {
  const prisma = getPrisma();
  const res = await prisma.pushDeviceToken.updateMany({
    where: {
      userId,
      ...(expoPushToken?.trim() ? { expoPushToken: expoPushToken.trim() } : {}),
      isActive: true,
    },
    data: { isActive: false },
  });
  return { deactivatedCount: res.count };
}

export async function getUserPushTokenStatus(userId: string, roleScope?: PushRoleScope) {
  const prisma = getPrisma();
  const tokens = await prisma.pushDeviceToken.findMany({
    where: {
      userId,
      isActive: true,
      ...(roleScope ? { roleScope } : {}),
    },
    orderBy: { lastSeenAt: 'desc' },
  });
  return {
    registered: tokens.length > 0,
    activeDeviceCount: tokens.length,
    devices: tokens.map((t) => ({
      id: t.id,
      roleScope: t.roleScope,
      platform: t.platform,
      deviceName: t.deviceName,
      tokenPreview:
        t.expoPushToken.length > 18
          ? `${t.expoPushToken.slice(0, 22)}...${t.expoPushToken.slice(-6)}`
          : t.expoPushToken,
      lastSeenAtIso: t.lastSeenAt.toISOString(),
    })),
  };
}

export async function sendPushToUser(input: {
  userId: string;
  roleScope: PushRoleScope;
  kind: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  bypassPrefs?: boolean;
}): Promise<PushDispatchResult> {
  const prisma = getPrisma();
  const [settings, scopedTokens] = await Promise.all([
    prisma.userSettings.findUnique({ where: { userId: input.userId } }),
    prisma.pushDeviceToken.findMany({
      where: {
        userId: input.userId,
        isActive: true,
        roleScope: input.roleScope,
      },
    }),
  ]);

  if (!input.bypassPrefs && !shouldSendPushByPrefs(input.kind, settings?.notificationPrefs)) {
    return {
      attempted: 0,
      sentCount: 0,
      failedCount: 0,
      deactivatedTokens: [],
      skippedReason: 'disabled_by_user_preferences',
    };
  }

  let tokens = scopedTokens;
  if (tokens.length === 0) {
    tokens = await prisma.pushDeviceToken.findMany({
      where: { userId: input.userId, isActive: true },
    });
  }

  if (tokens.length === 0) {
    return {
      attempted: 0,
      sentCount: 0,
      failedCount: 0,
      deactivatedTokens: [],
      skippedReason: 'no_active_device_tokens',
    };
  }

  const channelId = resolveNotificationChannelId(input.kind, input.roleScope);
  const messages: ExpoPushMessage[] = tokens.map((t) => ({
    to: t.expoPushToken,
    title: input.title,
    body: input.body,
    sound: 'default',
    priority: 'high',
    channelId,
    ttl: 600,
    data: {
      kind: input.kind,
      roleScope: input.roleScope,
      ...(input.data ?? {}),
    },
  }));

  if (env.NODE_ENV === 'test' || process.env.VITEST === 'true') {
    recordedTestDispatches.push({
      userId: input.userId,
      roleScope: input.roleScope,
      kind: input.kind,
      title: input.title,
      body: input.body,
      tokens: tokens.map((t) => t.expoPushToken),
      data: input.data,
    });
  }

  try {
    const tickets = await sendExpoPushChunks(messages);
    let sentCount = 0;
    let failedCount = 0;
    const deactivatedTokens: string[] = [];

    for (let idx = 0; idx < tickets.length; idx++) {
      const ticket = tickets[idx];
      const tokenStr = tokens[idx]?.expoPushToken;
      if (ticket?.status === 'ok') {
        sentCount += 1;
      } else {
        failedCount += 1;
        if (ticket?.details?.error === 'DeviceNotRegistered' && tokenStr) {
          deactivatedTokens.push(tokenStr);
        }
      }
    }

    if (deactivatedTokens.length > 0) {
      await prisma.pushDeviceToken.updateMany({
        where: { expoPushToken: { in: deactivatedTokens } },
        data: { isActive: false },
      });
    }

    return {
      attempted: messages.length,
      sentCount,
      failedCount,
      deactivatedTokens,
    };
  } catch (err) {
    console.warn('[push] Failed to send Expo push batch:', err);
    return {
      attempted: messages.length,
      sentCount: 0,
      failedCount: messages.length,
      deactivatedTokens: [],
      skippedReason: err instanceof Error ? err.message : 'push_transport_error',
    };
  }
}

export async function dispatchUserNotification(input: {
  userId: string;
  driverId?: string;
  roleScope: PushRoleScope;
  kind: string;
  rideId?: string | null;
  title: string;
  body: string;
  screen?: string;
  metadata?: Record<string, unknown>;
  bypassPrefs?: boolean;
}) {
  const prisma = getPrisma();
  const dataPayload: Record<string, unknown> = {
    ...(input.rideId ? { rideId: input.rideId } : {}),
    ...(input.screen ? { screen: input.screen } : {}),
    ...(input.metadata ?? {}),
  };

  const pushResult = await sendPushToUser({
    userId: input.userId,
    roleScope: input.roleScope,
    kind: input.kind,
    title: input.title,
    body: input.body,
    data: dataPayload,
    bypassPrefs: input.bypassPrefs,
  });

  const record = await prisma.notification.create({
    data: {
      id: generatePrefixedId('NTF'),
      userId: input.userId,
      roleScope: input.roleScope,
      kind: input.kind,
      rideId: input.rideId ?? null,
      title: input.title,
      body: input.body,
      pushSent: pushResult.sentCount > 0,
      metadata: {
        ...dataPayload,
        ...(input.driverId ? { driverId: input.driverId } : {}),
      } as object,
    },
  });

  const socketPayload = {
    id: record.id,
    userId: record.userId,
    roleScope: record.roleScope,
    kind: record.kind,
    rideId: record.rideId,
    title: record.title,
    body: record.body,
    isRead: record.isRead,
    createdAtIso: record.createdAt.toISOString(),
    metadata: record.metadata,
  };
  emitToUser(input.userId, 'notification:new', socketPayload);
  if (input.driverId) {
    emitToDriver(input.driverId, 'notification:new', socketPayload);
  }

  return { notification: record, pushResult };
}

export async function notifyCaptainsNewRidePush(input: {
  rideId: string;
  orderCode: string;
  customerId: string;
  vehicleCategory: string;
  vehicleLabel: string;
  pickupAddress: string;
  dropAddress: string;
  estimatedFareInr: number;
  estimatedDistanceKm: number;
}) {
  const prisma = getPrisma();
  const onlineDrivers = await prisma.driver.findMany({
    where: {
      accountStatus: 'verified',
      isOnline: true,
      availabilityStatus: { not: 'busy' },
      userId: { not: input.customerId },
    },
    select: {
      id: true,
      userId: true,
    },
    take: 50,
  });

  if (onlineDrivers.length === 0) return;

  await Promise.allSettled(
    onlineDrivers.map((drv) =>
      dispatchUserNotification({
        userId: drv.userId,
        driverId: drv.id,
        roleScope: 'captain',
        kind: 'ride_request',
        rideId: input.rideId,
        title: `New ${input.vehicleLabel} Request • ₹${input.estimatedFareInr}`,
        body: `${input.pickupAddress} → ${input.dropAddress} (${input.estimatedDistanceKm} km)`,
        screen: 'RiderRideDetail',
        metadata: {
          orderCode: input.orderCode,
          vehicleCategory: input.vehicleCategory,
        },
      })
    )
  );
}
