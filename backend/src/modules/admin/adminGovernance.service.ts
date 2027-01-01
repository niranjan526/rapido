import { env } from '../../config/env.js';
import { getStorageHealthLabel } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { generatePrefixedId, hashPassword } from '../../utils/crypto.js';
import { moneyNumber } from '../../utils/decimal.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { isRazorpayConfigured, isRazorpayXConfigured } from '../payments/razorpay.client.js';
import { recordAdminAudit, resolveAdminActor } from './adminShared.js';

export interface RoleDefinitionDto {
  id: string;
  roleKey: 'SUPER_ADMIN' | 'OPERATIONS_ADMIN' | 'FINANCE_ADMIN' | 'SUPPORT_AGENT';
  displayName: string;
  description: string;
  modules: string[];
  editable: boolean;
}

export interface GlobalPolicySettingsDto {
  baseSurgeCap: number;
  passRefundPolicy: 'Pro-Rata Only' | 'Full within 24h' | 'Admin Discretion';
  cancellationFeeRs: number;
  freeCancelWindowMins: number;
  passExpiryReminderDays: number;
}

export interface PlatformFeatureFlagsDto {
  distancePassEnabled: boolean;
  sharedRidePassEnabled: boolean;
  instantUpiPayouts: boolean;
  helmetMandatoryCheck: boolean;
  sosAutoEscalation: boolean;
  maintenanceMode: boolean;
}

const DEFAULT_ROLES: RoleDefinitionDto[] = [
  {
    id: 'role-super',
    roleKey: 'SUPER_ADMIN',
    displayName: 'Super Admin',
    description: 'Full platform governance, pricing, pass plans, cities & admin RBAC',
    modules: ['Dashboard', 'Admins', 'Roles', 'Cities', 'Commission', 'Settings', 'Security', 'Monitoring', 'Finance'],
    editable: false,
  },
  {
    id: 'role-ops',
    roleKey: 'OPERATIONS_ADMIN',
    displayName: 'Operations Admin',
    description: 'Live map, trips, drivers, KYC, riders, support tickets',
    modules: ['Dashboard', 'Customers', 'Riders/Drivers', 'Trips', 'Passes', 'Support'],
    editable: true,
  },
  {
    id: 'role-fin',
    roleKey: 'FINANCE_ADMIN',
    displayName: 'Finance Admin',
    description: 'Payments, payouts, refunds, pass revenue reports',
    modules: ['Dashboard', 'Payments', 'Passes (Reports)', 'Disputes'],
    editable: true,
  },
  {
    id: 'role-sup',
    roleKey: 'SUPPORT_AGENT',
    displayName: 'Support Agent',
    description: 'View-only on trips & users, handle complaints & disputes',
    modules: ['Dashboard', 'Trips (View)', 'Customers (View)', 'Support'],
    editable: true,
  },
];

const DEFAULT_FEATURE_FLAGS: PlatformFeatureFlagsDto = {
  distancePassEnabled: true,
  sharedRidePassEnabled: true,
  instantUpiPayouts: true,
  helmetMandatoryCheck: true,
  sosAutoEscalation: true,
  maintenanceMode: false,
};

const DEFAULT_GLOBAL_POLICIES: GlobalPolicySettingsDto = {
  baseSurgeCap: 1.8,
  passRefundPolicy: 'Pro-Rata Only',
  cancellationFeeRs: 25,
  freeCancelWindowMins: 3,
  passExpiryReminderDays: 2,
};

export async function ensureGovernanceSeeded() {
  const prisma = getPrisma();
  const [cityCount, commCount] = await Promise.all([
    prisma.cityConfig.count(),
    prisma.commissionRule.count(),
  ]);

  if (cityCount === 0) {
    await prisma.cityConfig.createMany({
      data: [
        {
          id: 'city-hyd',
          name: 'Hyderabad',
          state: 'Telangana',
          zones: ['Madhapur', 'Hitech City', 'Gachibowli', 'Kukatpally', 'Ameerpet'],
          active: true,
          serviceAvailable: true,
          passEnabled: true,
          assignedAdminEmails: ['admin@ultrarapido.in'],
        },
        {
          id: 'city-vtz',
          name: 'Visakhapatnam',
          state: 'Andhra Pradesh',
          zones: ['Dwaraka Nagar', 'MVP Colony', 'Gajuwaka'],
          active: true,
          serviceAvailable: true,
          passEnabled: true,
          assignedAdminEmails: ['admin@ultrarapido.in'],
        },
      ],
      skipDuplicates: true,
    });
  }

  if (commCount === 0) {
    await prisma.commissionRule.createMany({
      data: [
        {
          id: 'comm-global',
          scope: 'Global',
          target: 'All Standard Rides',
          commissionPct: '15.00',
          passFixedPayoutPerRide: '42.00',
          passFixedPayoutPerKm: '8.50',
          updatedBy: 'Operations Admin',
        },
        {
          id: 'comm-auto',
          scope: 'Ride Type',
          target: 'Auto & Bike',
          commissionPct: '12.00',
          passFixedPayoutPerRide: '45.00',
          passFixedPayoutPerKm: '9.00',
          updatedBy: 'Operations Admin',
        },
      ],
      skipDuplicates: true,
    });
  }

  await Promise.all([
    prisma.adminSetting.upsert({
      where: { key: 'role_definitions' },
      update: {},
      create: { key: 'role_definitions', value: DEFAULT_ROLES as unknown as object },
    }),
    prisma.adminSetting.upsert({
      where: { key: 'feature_flags' },
      update: {},
      create: { key: 'feature_flags', value: DEFAULT_FEATURE_FLAGS as unknown as object },
    }),
    prisma.adminSetting.upsert({
      where: { key: 'global_policies' },
      update: {},
      create: { key: 'global_policies', value: DEFAULT_GLOBAL_POLICIES as unknown as object },
    }),
  ]);
}

async function getSettingValue<T>(key: string, fallback: T): Promise<T> {
  const row = await getPrisma().adminSetting.findUnique({ where: { key } });
  return row ? (row.value as T) : fallback;
}

export async function getSystemHealthDiagnostics() {
  const prisma = getPrisma();
  const started = Date.now();
  let dbHealthy = true;
  let dbLatencyMs: number | null = null;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - started;
  } catch {
    dbHealthy = false;
  }

  const nowLabel = new Date().toLocaleTimeString('en-IN');
  const storageLabel = getStorageHealthLabel();
  const hasSms = Boolean(
    env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_VERIFY_SERVICE_SID
  );
  const hasEmail = Boolean(
    env.BREVO_API_KEY || env.RESEND_API_KEY || env.EMAIL_WEBHOOK_URL || (env.SMTP_HOST && env.EMAIL_FROM)
  );

  return [
    {
      id: 'svc-api',
      service: 'Unified Node/Express API',
      status: 'Operational' as const,
      latencyMs: dbLatencyMs ?? 10,
      detail: `Connected (${env.NODE_ENV}) · Auth, Customer, Driver & Admin APIs live`,
      lastChecked: nowLabel,
    },
    {
      id: 'svc-db',
      service: 'PostgreSQL Primary Database',
      status: dbHealthy ? ('Operational' as const) : ('Degraded' as const),
      latencyMs: dbLatencyMs,
      detail: dbHealthy ? 'PostgreSQL Prisma pool responsive' : 'Database connectivity check failed',
      lastChecked: nowLabel,
    },
    {
      id: 'svc-storage',
      service: 'Cloud Media Storage',
      status: storageLabel === 'local' && env.NODE_ENV === 'production' ? ('Degraded' as const) : ('Operational' as const),
      latencyMs: 25,
      detail: `Active storage backend: ${storageLabel}`,
      lastChecked: nowLabel,
    },
    {
      id: 'svc-pay',
      service: 'Razorpay Gateway & RazorpayX Payouts',
      status: isRazorpayConfigured()
        ? isRazorpayXConfigured()
          ? ('Operational' as const)
          : ('Degraded' as const)
        : ('Unconfigured' as const),
      latencyMs: isRazorpayConfigured() ? 110 : null,
      detail: isRazorpayConfigured()
        ? isRazorpayXConfigured()
          ? 'Payments & RazorpayX payouts configured'
          : 'Checkout configured; RazorpayX payouts awaiting live account activation'
        : 'Configure RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET',
      lastChecked: nowLabel,
    },
    {
      id: 'svc-otp',
      service: 'OTP & Notification Dispatch (SMS + Email + Socket.IO)',
      status: hasSms || hasEmail ? ('Operational' as const) : ('Degraded' as const),
      latencyMs: 18,
      detail: `SMS: ${hasSms ? 'Twilio Verify' : 'Dev'} · Email: ${hasEmail ? 'Configured' : 'Dev'} · Socket.IO: Live`,
      lastChecked: nowLabel,
    },
  ];
}

export async function getSuperAdminGovernanceSnapshot() {
  await ensureGovernanceSeeded();
  const prisma = getPrisma();

  const [
    admins,
    roles,
    cities,
    activeRidesByZone,
    commissionRows,
    auditRows,
    featureFlags,
    globalPolicies,
    serviceHealth,
  ] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'admin' },
      orderBy: { createdAt: 'asc' },
    }),
    getSettingValue<RoleDefinitionDto[]>('role_definitions', DEFAULT_ROLES),
    prisma.cityConfig.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.ride.groupBy({
      by: ['pickupZone'],
      where: { status: { in: ['requested', 'searching', 'accepted', 'arrived', 'in_progress'] } },
      _count: { _all: true },
    }),
    prisma.commissionRule.findMany({ orderBy: { updatedAt: 'desc' } }),
    prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    getSettingValue<PlatformFeatureFlagsDto>('feature_flags', DEFAULT_FEATURE_FLAGS),
    getSettingValue<GlobalPolicySettingsDto>('global_policies', DEFAULT_GLOBAL_POLICIES),
    getSystemHealthDiagnostics(),
  ]);

  const adminUsers = admins.map((a) => {
    const meta = (a.adminMeta && typeof a.adminMeta === 'object' ? a.adminMeta : {}) as Record<
      string,
      unknown
    >;
    const isSuper =
      a.id === 'admin-1' ||
      a.lastName === 'SUPER_ADMIN' ||
      Boolean(a.email?.toLowerCase().includes('superadmin'));
    return {
      id: a.id,
      name: a.fullName,
      email: a.email ?? '',
      role: isSuper ? ('SUPER_ADMIN' as const) : ('ADMIN' as const),
      subRole: (typeof meta.subRole === 'string'
        ? meta.subRole
        : isSuper
          ? 'SUPER_ADMIN'
          : 'OPERATIONS_ADMIN') as RoleDefinitionDto['roleKey'],
      zone: a.adminZone || 'All Cities',
      permissions: Array.isArray(meta.permissions)
        ? meta.permissions.map(String)
        : isSuper
          ? ['All Permissions']
          : ['Live Rides', 'Captain KYC'],
      restrictedModules: Array.isArray(meta.restrictedModules)
        ? meta.restrictedModules.map(String)
        : [],
      status: a.accountStatus === 'suspended' ? ('Suspended' as const) : ('Active' as const),
      lastActive: a.updatedAt.toISOString(),
    };
  });

  const formattedCities = cities.map((c) => {
    const zones = Array.isArray(c.zones) ? c.zones.map(String) : [];
    const activeCount = activeRidesByZone
      .filter((z) => z.pickupZone?.toLowerCase().includes(c.name.toLowerCase()))
      .reduce((s, z) => s + z._count._all, 0);
    return {
      id: c.id,
      name: c.name,
      state: c.state,
      zones,
      active: c.active,
      serviceAvailable: c.serviceAvailable,
      passEnabled: c.passEnabled,
      assignedAdminEmails: Array.isArray(c.assignedAdminEmails)
        ? c.assignedAdminEmails.map(String)
        : [],
      activeRidesCount: activeCount,
    };
  });

  const commissionRules = commissionRows.map((r) => ({
    id: r.id,
    scope: r.scope as 'Global' | 'City' | 'Ride Type',
    target: r.target,
    commissionPct: Number(r.commissionPct),
    passFixedPayoutPerRide: moneyNumber(r.passFixedPayoutPerRide),
    passFixedPayoutPerKm: moneyNumber(r.passFixedPayoutPerKm),
    updatedAt: r.updatedAt.toISOString(),
    updatedBy: r.updatedBy,
  }));

  const auditLogs = auditRows.map((a) => ({
    id: a.id,
    actorName: a.actorName,
    actorRole: a.actorRole === 'SUPER_ADMIN' ? ('SUPER_ADMIN' as const) : ('ADMIN' as const),
    action: a.action,
    target: a.target,
    timestamp: a.createdAt.toISOString(),
  }));

  const securityEvents = auditRows.map((a) => ({
    id: a.id,
    actorEmail: a.actorEmail,
    eventType: a.eventType as
      | 'Login Success'
      | 'Failed Login'
      | 'Role Change'
      | 'Permission Change'
      | 'Sensitive Action',
    ipOrDevice: a.ipOrDevice,
    detail: a.detail || a.action,
    timestamp: a.createdAt.toISOString(),
  }));

  return {
    adminUsers,
    roles,
    cities: formattedCities,
    commissionRules,
    securityEvents,
    serviceHealth,
    globalPolicies,
    featureFlags,
    auditLogs,
  };
}

export async function createPortalAdminUser(input: {
  actorAdminUserId: string;
  name: string;
  email: string;
  password?: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
  subRole?: RoleDefinitionDto['roleKey'];
  zone: string;
  permissions: string[];
  restrictedModules?: string[];
}) {
  const prisma = getPrisma();
  const cleanEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
  if (existing) {
    throw new ConflictError('An account with this email already exists.');
  }

  const pwHash = await hashPassword(input.password || 'Admin@12345');
  const isSuper = input.role === 'SUPER_ADMIN' || input.subRole === 'SUPER_ADMIN';
  const created = await prisma.user.create({
    data: {
      id: generatePrefixedId('ADM'),
      fullName: input.name.trim(),
      firstName: input.name.trim().split(/\s+/)[0] || input.name.trim(),
      lastName: isSuper ? 'SUPER_ADMIN' : null,
      email: cleanEmail,
      passwordHash: pwHash,
      authProvider: 'password',
      role: 'admin',
      adminZone: input.zone.trim() || 'Hyderabad',
      adminMeta: {
        subRole: input.subRole ?? (isSuper ? 'SUPER_ADMIN' : 'OPERATIONS_ADMIN'),
        permissions: input.permissions,
        restrictedModules: input.restrictedModules ?? [],
      },
      isEmailVerified: true,
    },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Role Change',
    action: `Created ${input.subRole ?? input.role} account`,
    target: `${created.fullName} (${created.adminZone})`,
    detail: `Provisioned ${cleanEmail} as ${input.subRole ?? input.role}`,
  });

  const { adminUsers } = await getSuperAdminGovernanceSnapshot();
  return adminUsers.find((u) => u.id === created.id)!;
}

export async function updatePortalAdminUser(input: {
  actorAdminUserId: string;
  adminId: string;
  name?: string;
  zone?: string;
  role?: 'ADMIN' | 'SUPER_ADMIN';
  subRole?: RoleDefinitionDto['roleKey'];
  permissions?: string[];
  restrictedModules?: string[];
}) {
  const prisma = getPrisma();
  const target = await prisma.user.findUnique({ where: { id: input.adminId } });
  if (!target || target.role !== 'admin') {
    throw new NotFoundError('Administrator account not found.');
  }

  const prevMeta = (
    target.adminMeta && typeof target.adminMeta === 'object' ? target.adminMeta : {}
  ) as Record<string, unknown>;
  const isSuper =
    input.role === 'SUPER_ADMIN' || input.subRole === 'SUPER_ADMIN'
      ? true
      : input.role === 'ADMIN'
        ? false
        : target.lastName === 'SUPER_ADMIN';

  await prisma.user.update({
    where: { id: target.id },
    data: {
      ...(input.name ? { fullName: input.name.trim() } : {}),
      ...(input.zone ? { adminZone: input.zone.trim() } : {}),
      lastName: isSuper ? 'SUPER_ADMIN' : null,
      adminMeta: {
        subRole: input.subRole ?? prevMeta.subRole ?? (isSuper ? 'SUPER_ADMIN' : 'OPERATIONS_ADMIN'),
        permissions: input.permissions ?? prevMeta.permissions ?? [],
        restrictedModules: input.restrictedModules ?? prevMeta.restrictedModules ?? [],
      },
    },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Permission Change',
    action: 'Updated admin role & permissions',
    target: target.fullName,
    detail: `Updated permissions for ${target.email ?? target.id}`,
  });

  const { adminUsers } = await getSuperAdminGovernanceSnapshot();
  return adminUsers.find((u) => u.id === target.id)!;
}

export async function togglePortalAdminUserStatus(input: {
  actorAdminUserId: string;
  adminId: string;
}) {
  const prisma = getPrisma();
  const target = await prisma.user.findUnique({ where: { id: input.adminId } });
  if (!target || target.role !== 'admin') {
    throw new NotFoundError('Administrator account not found.');
  }
  if (target.id === input.actorAdminUserId) {
    throw new ForbiddenError('You cannot suspend your own active Super Admin session.');
  }

  const nextDbStatus = target.accountStatus === 'suspended' ? 'active' : 'suspended';
  await prisma.user.update({
    where: { id: target.id },
    data: { accountStatus: nextDbStatus },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Sensitive Action',
    action: nextDbStatus === 'suspended' ? 'Deactivated admin' : 'Activated admin',
    target: target.fullName,
    detail: `${nextDbStatus === 'suspended' ? 'Suspended' : 'Activated'} ${target.email ?? target.id}`,
  });

  const { adminUsers } = await getSuperAdminGovernanceSnapshot();
  return adminUsers.find((u) => u.id === target.id)!;
}

export async function createPortalRole(input: {
  actorAdminUserId: string;
  roleKey?: RoleDefinitionDto['roleKey'];
  displayName: string;
  description: string;
  modules: string[];
}) {
  await ensureGovernanceSeeded();
  const roles = await getSettingValue<RoleDefinitionDto[]>('role_definitions', DEFAULT_ROLES);
  const created: RoleDefinitionDto = {
    id: generatePrefixedId('ROLE'),
    roleKey: input.roleKey ?? 'OPERATIONS_ADMIN',
    displayName: input.displayName.trim(),
    description: input.description.trim(),
    modules: input.modules,
    editable: true,
  };
  await getPrisma().adminSetting.update({
    where: { key: 'role_definitions' },
    data: {
      value: [created, ...roles] as unknown as object,
      updatedByAdminId: input.actorAdminUserId,
    },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Role Change',
    action: 'Created RBAC role definition',
    target: created.displayName,
  });

  return created;
}

export async function updatePortalRoleModules(input: {
  actorAdminUserId: string;
  roleId: string;
  modules: string[];
}) {
  await ensureGovernanceSeeded();
  const roles = await getSettingValue<RoleDefinitionDto[]>('role_definitions', DEFAULT_ROLES);
  const target = roles.find((r) => r.id === input.roleId);
  if (!target) throw new NotFoundError('Role definition not found.');

  const next = roles.map((r) => (r.id === input.roleId ? { ...r, modules: input.modules } : r));
  await getPrisma().adminSetting.update({
    where: { key: 'role_definitions' },
    data: {
      value: next as unknown as object,
      updatedByAdminId: input.actorAdminUserId,
    },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Permission Change',
    action: `Updated modules for ${target.displayName}`,
    target: input.modules.join(', '),
  });

  return next.find((r) => r.id === input.roleId)!;
}

export async function deletePortalRole(input: { actorAdminUserId: string; roleId: string }) {
  await ensureGovernanceSeeded();
  const roles = await getSettingValue<RoleDefinitionDto[]>('role_definitions', DEFAULT_ROLES);
  const target = roles.find((r) => r.id === input.roleId);
  if (!target) throw new NotFoundError('Role definition not found.');
  if (!target.editable) {
    throw new ForbiddenError('Built-in Super Admin role cannot be deleted.');
  }

  const next = roles.filter((r) => r.id !== input.roleId);
  await getPrisma().adminSetting.update({
    where: { key: 'role_definitions' },
    data: {
      value: next as unknown as object,
      updatedByAdminId: input.actorAdminUserId,
    },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Role Change',
    action: 'Deleted RBAC role definition',
    target: target.displayName,
  });

  return { deleted: true };
}

export async function createPortalCity(input: {
  actorAdminUserId: string;
  name: string;
  state: string;
  zones: string[];
  active?: boolean;
  serviceAvailable?: boolean;
  passEnabled?: boolean;
  assignedAdminEmails?: string[];
}) {
  const prisma = getPrisma();
  const existing = await prisma.cityConfig.findUnique({ where: { name: input.name.trim() } });
  if (existing) throw new ConflictError(`City ${input.name.trim()} already exists.`);

  const created = await prisma.cityConfig.create({
    data: {
      id: generatePrefixedId('CITY'),
      name: input.name.trim(),
      state: input.state.trim(),
      zones: input.zones,
      active: input.active ?? true,
      serviceAvailable: input.serviceAvailable ?? true,
      passEnabled: input.passEnabled ?? true,
      assignedAdminEmails: input.assignedAdminEmails ?? [],
    },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    action: `Added operating city ${created.name}`,
    target: created.state,
  });

  const { cities } = await getSuperAdminGovernanceSnapshot();
  return cities.find((c) => c.id === created.id)!;
}

export async function updatePortalCity(input: {
  actorAdminUserId: string;
  cityId: string;
  zones?: string[];
  active?: boolean;
  serviceAvailable?: boolean;
  passEnabled?: boolean;
  assignedAdminEmails?: string[];
}) {
  const prisma = getPrisma();
  const existing = await prisma.cityConfig.findUnique({ where: { id: input.cityId } });
  if (!existing) throw new NotFoundError('City configuration not found.');

  await prisma.cityConfig.update({
    where: { id: existing.id },
    data: {
      ...(input.zones !== undefined ? { zones: input.zones } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(input.serviceAvailable !== undefined
        ? { serviceAvailable: input.serviceAvailable }
        : {}),
      ...(input.passEnabled !== undefined ? { passEnabled: input.passEnabled } : {}),
      ...(input.assignedAdminEmails !== undefined
        ? { assignedAdminEmails: input.assignedAdminEmails }
        : {}),
    },
  });

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    action: 'Updated city configuration',
    target: existing.name,
  });

  const { cities } = await getSuperAdminGovernanceSnapshot();
  return cities.find((c) => c.id === existing.id)!;
}

export async function createPortalCommissionRule(input: {
  actorAdminUserId: string;
  scope: 'Global' | 'City' | 'Ride Type';
  target: string;
  commissionPct: number;
  passFixedPayoutPerRide: number;
  passFixedPayoutPerKm: number;
}) {
  const actor = await resolveAdminActor(input.actorAdminUserId);
  const created = await getPrisma().commissionRule.create({
    data: {
      id: generatePrefixedId('COMM'),
      scope: input.scope,
      target: input.target.trim(),
      commissionPct: input.commissionPct.toFixed(2),
      passFixedPayoutPerRide: input.passFixedPayoutPerRide.toFixed(2),
      passFixedPayoutPerKm: input.passFixedPayoutPerKm.toFixed(2),
      updatedBy: actor.actorName,
    },
  });

  await recordAdminAudit({
    ...actor,
    action: `Created ${input.scope} commission rule`,
    target: `${created.target} (${input.commissionPct}%)`,
  });

  const { commissionRules } = await getSuperAdminGovernanceSnapshot();
  return commissionRules.find((r) => r.id === created.id)!;
}

export async function updatePortalCommissionRule(input: {
  actorAdminUserId: string;
  ruleId: string;
  commissionPct?: number;
  passFixedPayoutPerRide?: number;
  passFixedPayoutPerKm?: number;
}) {
  const prisma = getPrisma();
  const existing = await prisma.commissionRule.findUnique({ where: { id: input.ruleId } });
  if (!existing) throw new NotFoundError('Commission rule not found.');

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await prisma.commissionRule.update({
    where: { id: existing.id },
    data: {
      ...(input.commissionPct !== undefined
        ? { commissionPct: input.commissionPct.toFixed(2) }
        : {}),
      ...(input.passFixedPayoutPerRide !== undefined
        ? { passFixedPayoutPerRide: input.passFixedPayoutPerRide.toFixed(2) }
        : {}),
      ...(input.passFixedPayoutPerKm !== undefined
        ? { passFixedPayoutPerKm: input.passFixedPayoutPerKm.toFixed(2) }
        : {}),
      updatedBy: actor.actorName,
    },
  });

  await recordAdminAudit({
    ...actor,
    action: `Updated commission rule (${existing.target})`,
    target: `${input.commissionPct ?? Number(existing.commissionPct)}%`,
  });

  const { commissionRules } = await getSuperAdminGovernanceSnapshot();
  return commissionRules.find((r) => r.id === existing.id)!;
}

export async function updatePlatformGovernanceSettings(input: {
  actorAdminUserId: string;
  featureFlags?: Partial<PlatformFeatureFlagsDto>;
  globalPolicies?: Partial<GlobalPolicySettingsDto>;
}) {
  await ensureGovernanceSeeded();
  const prisma = getPrisma();
  const [currFlags, currPolicies] = await Promise.all([
    getSettingValue<PlatformFeatureFlagsDto>('feature_flags', DEFAULT_FEATURE_FLAGS),
    getSettingValue<GlobalPolicySettingsDto>('global_policies', DEFAULT_GLOBAL_POLICIES),
  ]);

  const nextFlags = input.featureFlags ? { ...currFlags, ...input.featureFlags } : currFlags;
  const nextPolicies = input.globalPolicies
    ? { ...currPolicies, ...input.globalPolicies }
    : currPolicies;

  await Promise.all([
    prisma.adminSetting.update({
      where: { key: 'feature_flags' },
      data: { value: nextFlags as unknown as object, updatedByAdminId: input.actorAdminUserId },
    }),
    prisma.adminSetting.update({
      where: { key: 'global_policies' },
      data: {
        value: nextPolicies as unknown as object,
        updatedByAdminId: input.actorAdminUserId,
      },
    }),
  ]);

  const actor = await resolveAdminActor(input.actorAdminUserId);
  await recordAdminAudit({
    ...actor,
    eventType: 'Sensitive Action',
    action: 'Updated platform governance policies / flags',
    target: 'Platform Settings',
  });

  return { featureFlags: nextFlags, globalPolicies: nextPolicies };
}
