import type { NextFunction, Request, Response } from 'express';
import { getPrisma } from '../../db/prisma.js';
import { emitToAdmins } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { ForbiddenError } from '../../utils/errors.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';

export type PortalVehicleType =
  | 'Bike'
  | 'Bike Lite'
  | 'Auto'
  | 'Car'
  | 'Maxi Cab'
  | 'Travels Van';

export const VEHICLE_CATEGORY_TO_PORTAL: Record<string, PortalVehicleType> = {
  bike: 'Bike',
  bike_lite: 'Bike Lite',
  auto: 'Auto',
  car: 'Car',
  maxi_cab: 'Maxi Cab',
  travels_van: 'Travels Van',
};

export const PORTAL_VEHICLE_TO_CATEGORY: Record<string, string> = {
  Bike: 'bike',
  'Bike Lite': 'bike_lite',
  Auto: 'auto',
  Car: 'car',
  'Maxi Cab': 'maxi_cab',
  'Travels Van': 'travels_van',
  bike: 'bike',
  bike_lite: 'bike_lite',
  auto: 'auto',
  car: 'car',
  maxi_cab: 'maxi_cab',
  travels_van: 'travels_van',
};

export function mapVehicleCategoryToPortal(category?: string | null): PortalVehicleType {
  if (!category) return 'Bike';
  return VEHICLE_CATEGORY_TO_PORTAL[category.trim().toLowerCase()] ?? 'Bike';
}

export function mapPortalVehicleToDb(vehicleType?: string | null): string {
  if (!vehicleType) return 'bike';
  return (
    PORTAL_VEHICLE_TO_CATEGORY[vehicleType.trim()] ??
    PORTAL_VEHICLE_TO_CATEGORY[vehicleType.trim().toLowerCase()] ??
    'bike'
  );
}

export async function notifyAllAdmins(input: {
  kind: string;
  category: string;
  title: string;
  message: string;
  targetRoute: string;
  targetEntityId?: string;
  severity?: 'info' | 'success' | 'warning' | 'critical';
  socketEvent?: string;
  socketPayload?: Record<string, unknown>;
  extraMeta?: Record<string, unknown>;
}) {
  const prisma = getPrisma();
  const admins = await prisma.user.findMany({
    where: { role: 'admin', accountStatus: { not: 'suspended' } },
    select: { id: true },
  });

  const severity = input.severity ?? 'info';
  const dedupeKey = `${input.category}_${input.targetEntityId ?? Date.now()}`;

  if (admins.length > 0) {
    await Promise.all(
      admins.map((admin) =>
        prisma.notification.create({
          data: {
            id: generatePrefixedId('NTF'),
            userId: admin.id,
            roleScope: 'admin',
            kind: input.kind,
            title: input.title,
            body: input.message,
            metadata: {
              category: input.category,
              targetRoute: input.targetRoute,
              ...(input.targetEntityId ? { targetEntityId: input.targetEntityId } : {}),
              severity,
              dedupeKey,
              ...(input.extraMeta ?? {}),
            },
          },
        })
      )
    );
    void Promise.allSettled(
      admins.map((admin) =>
        pushNotificationsService.sendPushToUser({
          userId: admin.id,
          roleScope: 'admin',
          kind: input.kind,
          title: input.title,
          body: input.message,
          data: {
            targetRoute: input.targetRoute,
            ...(input.targetEntityId ? { targetEntityId: input.targetEntityId } : {}),
          },
          bypassPrefs: severity === 'critical',
        })
      )
    ).catch(() => {});
  }

  emitToAdmins(input.socketEvent ?? 'admin:notification', {
    id: generatePrefixedId('EVT'),
    dedupeKey,
    category: input.category,
    title: input.title,
    message: input.message,
    targetRoute: input.targetRoute,
    ...(input.targetEntityId ? { targetEntityId: input.targetEntityId } : {}),
    severity,
    read: false,
    createdAt: new Date().toISOString(),
    timestampMs: Date.now(),
    source: 'api',
    ...(input.socketPayload ?? {}),
  });
}

export async function recordAdminAudit(input: {
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  eventType?:
    | 'Login Success'
    | 'Failed Login'
    | 'Role Change'
    | 'Permission Change'
    | 'Sensitive Action';
  action: string;
  target: string;
  ipOrDevice?: string;
  detail?: string;
}) {
  try {
    await getPrisma().adminAuditLog.create({
      data: {
        id: generatePrefixedId('AUD'),
        actorUserId: input.actorUserId ?? null,
        actorEmail: input.actorEmail ?? 'system@ultrarapido.in',
        actorName: input.actorName ?? 'Administrator',
        actorRole: input.actorRole ?? 'ADMIN',
        eventType: input.eventType ?? 'Sensitive Action',
        action: input.action,
        target: input.target,
        ipOrDevice: input.ipOrDevice ?? 'Admin Portal Web',
        detail: input.detail ?? input.action,
      },
    });
  } catch (err) {
    console.warn('[adminAudit] Failed to record audit log:', err);
  }
}

export async function resolveAdminActor(adminUserId: string) {
  const user = await getPrisma().user.findUnique({
    where: { id: adminUserId },
    select: { id: true, email: true, fullName: true, lastName: true, role: true },
  });
  const isSuper =
    user?.id === 'admin-1' ||
    user?.lastName === 'SUPER_ADMIN' ||
    Boolean(user?.email?.toLowerCase().includes('superadmin'));
  return {
    actorUserId: user?.id ?? adminUserId,
    actorEmail: user?.email ?? 'admin@ultrarapido.in',
    actorName: user?.fullName ?? 'Administrator',
    actorRole: isSuper ? 'SUPER_ADMIN' : 'ADMIN',
  };
}

export async function requireSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      next(new ForbiddenError('Authentication required.', 'FORBIDDEN'));
      return;
    }
    const actor = await resolveAdminActor(req.user.userId);
    if (actor.actorRole !== 'SUPER_ADMIN') {
      next(new ForbiddenError('Super Admin clearance is required.', 'SUPER_ADMIN_REQUIRED'));
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
}
