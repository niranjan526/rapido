import { VEHICLE_PRICING_CATALOG } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { emitToDriver } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';

function getPeriodRange(period: 'lifetime' | 'daily' | 'weekly' | 'monthly'): Date | null {
  const now = new Date();
  if (period === 'lifetime') return null;
  if (period === 'daily') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (period === 'weekly') {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  }
  return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
}

async function getDriverOrThrow(userId: string) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({ where: { userId } });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }
  return driver;
}

export async function getEarningsSummary(
  userId: string,
  period: 'lifetime' | 'daily' | 'weekly' | 'monthly'
) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  const since = getPeriodRange(period);

  const earnings = await prisma.driverEarning.findMany({
    where: {
      driverId: driver.id,
      ...(since ? { earnedAt: { gte: since } } : {}),
    },
    orderBy: { earnedAt: 'desc' },
  });

  let gross = d(0);
  let commission = d(0);
  let incentive = d(0);
  let bonus = d(0);
  let adjustment = d(0);
  let cancellationEarnings = d(0);
  let net = d(0);

  for (const e of earnings) {
    gross = gross.plus(d(e.grossFareInr));
    commission = commission.plus(d(e.platformCommissionInr));
    incentive = incentive.plus(d(e.incentiveInr));
    bonus = bonus.plus(d(e.bonusInr));
    adjustment = adjustment.plus(d(e.adjustmentInr));
    net = net.plus(d(e.netEarningInr));
    if (e.earningKind === 'cancellation_protection') {
      cancellationEarnings = cancellationEarnings.plus(d(e.netEarningInr));
    }
  }

  return {
    period,
    tripsCount: earnings.length,
    grossFareInr: moneyNumber(gross),
    platformCommissionInr: moneyNumber(commission),
    incentivesInr: moneyNumber(incentive),
    bonusesInr: moneyNumber(bonus),
    adjustmentsInr: moneyNumber(adjustment),
    cancellationEarningsInr: moneyNumber(cancellationEarnings),
    netEarningsInr: moneyNumber(net),
    items: earnings.slice(0, 50).map((e) => ({
      ...e,
      grossFareInr: moneyNumber(e.grossFareInr),
      platformCommissionInr: moneyNumber(e.platformCommissionInr),
      commissionPercent: Number(e.commissionPercent),
      incentiveInr: moneyNumber(e.incentiveInr),
      bonusInr: moneyNumber(e.bonusInr),
      adjustmentInr: moneyNumber(e.adjustmentInr),
      netEarningInr: moneyNumber(e.netEarningInr),
    })),
  };
}

export async function getDriverWallet(userId: string) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);

  const wallet = await prisma.wallet.upsert({
    where: { userId_accountScope: { userId, accountScope: 'captain' } },
    update: {},
    create: {
      id: generatePrefixedId('WLT'),
      userId,
      accountScope: 'captain',
      balanceInr: '0.00',
    },
  });

  const [payoutAccounts, transactions] = await Promise.all([
    prisma.payoutAccount.findMany({
      where: { driverId: driver.id },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.walletTransaction.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
  ]);

  return {
    walletId: wallet.id,
    driverId: driver.id,
    balanceInr: moneyNumber(wallet.balanceInr),
    pendingInr: moneyNumber(wallet.pendingInr),
    lifetimeEarnedInr: moneyNumber(wallet.lifetimeEarnedInr),
    lifetimeWithdrawnInr: moneyNumber(wallet.lifetimeWithdrawnInr),
    dailyTransferLimit: wallet.dailyTransferLimit,
    transfersUsedToday: wallet.transfersUsedToday,
    remainingTransfersToday: Math.max(0, wallet.dailyTransferLimit - wallet.transfersUsedToday),
    minimumWithdrawalInr: 100,
    currency: wallet.currency,
    linkedPayoutAccount: payoutAccounts.find((a) => a.isPrimary) ?? payoutAccounts[0] ?? null,
    payoutAccounts,
    recentTransactions: transactions.map((t) => ({
      ...t,
      amountInr: moneyNumber(t.amountInr),
      balanceBeforeInr: moneyNumber(t.balanceBeforeInr),
      balanceAfterInr: moneyNumber(t.balanceAfterInr),
      createdAtIso: t.createdAt.toISOString(),
    })),
  };
}

export async function listDriverWalletTransactions(
  userId: string,
  query: { page?: unknown; limit?: unknown; status?: string; filter?: string; category?: string }
) {
  const prisma = getPrisma();
  const wallet = await prisma.wallet.findUnique({
    where: { userId_accountScope: { userId, accountScope: 'captain' } },
  });
  const pagination = parsePagination(query);
  if (!wallet) {
    return buildPaginatedResponse([], 0, pagination);
  }

  const effectiveStatus = query.status ?? (query.filter === 'pending' ? 'pending' : undefined);
  const where = {
    walletId: wallet.id,
    ...(effectiveStatus && effectiveStatus !== 'all' ? { status: effectiveStatus } : {}),
    ...(query.category ? { category: query.category } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.walletTransaction.count({ where }),
    prisma.walletTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
  ]);

  return buildPaginatedResponse(
    rows.map((t) => ({
      ...t,
      amountInr: moneyNumber(t.amountInr),
      balanceBeforeInr: moneyNumber(t.balanceBeforeInr),
      balanceAfterInr: moneyNumber(t.balanceAfterInr),
      createdAtIso: t.createdAt.toISOString(),
    })),
    total,
    pagination
  );
}

export async function addPayoutAccount(
  userId: string,
  input: {
    accountType: 'bank' | 'upi';
    holderName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
    isPrimary?: boolean;
    isDefault?: boolean;
  }
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({
    where: { userId },
    include: { user: { select: { fullName: true } } },
  });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

  if (input.accountType === 'bank' && (!input.accountNumber || !input.ifscCode)) {
    throw new BadRequestError('Bank account number and IFSC code are required.');
  }
  if (input.accountType === 'upi' && !input.upiId) {
    throw new BadRequestError('UPI ID is required for UPI payout accounts.');
  }

  const label =
    input.accountType === 'upi'
      ? `UPI • ${input.upiId}`
      : `Bank •••• ${input.accountNumber!.slice(-4)}`;
  const primaryFlag = input.isPrimary ?? input.isDefault ?? true;

  const created = await prisma.$transaction(async (tx) => {
    if (primaryFlag) {
      await tx.payoutAccount.updateMany({
        where: { driverId: driver.id },
        data: { isPrimary: false },
      });
    }
    return tx.payoutAccount.create({
      data: {
        id: generatePrefixedId('PA'),
        driverId: driver.id,
        accountType: input.accountType,
        accountLabel: label,
        holderName: input.holderName || driver.user.fullName,
        accountNumber: input.accountNumber ?? null,
        ifscCode: input.ifscCode?.toUpperCase() ?? null,
        upiId: input.upiId ?? null,
        isPrimary: primaryFlag,
        isVerified: true,
      },
    });
  });

  return created;
}

export async function listPayoutAccounts(userId: string) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  return prisma.payoutAccount.findMany({
    where: { driverId: driver.id },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function deletePayoutAccount(userId: string, accountId: string) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  const res = await prisma.payoutAccount.deleteMany({
    where: { id: accountId, driverId: driver.id },
  });
  if (res.count === 0) {
    throw new NotFoundError('Payout account not found.');
  }
  return { deleted: true };
}

export async function requestPayout(
  userId: string,
  input: {
    amountInr: number;
    destination?: string;
    payoutAccountId?: string;
    idempotencyKey: string;
  }
) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);

  const existingIdemp = await prisma.payoutRequest.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existingIdemp) {
    const serialized = {
      ...existingIdemp,
      amountInr: moneyNumber(existingIdemp.amountInr),
    };
    return {
      idempotent: true,
      duplicatePrevented: true,
      payout: serialized,
      payoutRequest: serialized,
    };
  }

  const reqAmount = d(input.amountInr);
  if (reqAmount.lt(100)) {
    throw new BadRequestError(
      'Minimum payout withdrawal amount is ₹100.',
      { minimumAmountInr: 100 },
      'MINIMUM_WITHDRAWAL_NOT_MET'
    );
  }

  let resolvedDestination = input.destination?.trim() || '';
  if (!resolvedDestination) {
    const acc = input.payoutAccountId
      ? await prisma.payoutAccount.findFirst({
          where: { id: input.payoutAccountId, driverId: driver.id },
        })
      : await prisma.payoutAccount.findFirst({
          where: { driverId: driver.id, isPrimary: true },
        });
    if (!acc) {
      throw new BadRequestError('Link a bank account or UPI ID before requesting payout.');
    }
    resolvedDestination = acc.accountLabel;
  }

  const created = await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({
      where: { userId_accountScope: { userId, accountScope: 'captain' } },
    });
    if (!wallet) {
      throw new NotFoundError('Captain wallet not found.');
    }
    if (wallet.transfersUsedToday >= wallet.dailyTransferLimit) {
      throw new ConflictError('Daily payout transfer limit reached.', undefined, 'DAILY_TRANSFER_LIMIT_REACHED');
    }

    const before = d(wallet.balanceInr);
    if (before.lt(reqAmount)) {
      throw new BadRequestError(
        'Insufficient withdrawable wallet balance.',
        { availableBalanceInr: moneyNumber(before) },
        'INSUFFICIENT_WALLET_BALANCE'
      );
    }

    const after = before.minus(reqAmount);
    const nextPending = d(wallet.pendingInr).plus(reqAmount);

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceInr: after.toFixed(2),
        pendingInr: nextPending.toFixed(2),
        transfersUsedToday: { increment: 1 },
      },
    });

    const payout = await tx.payoutRequest.create({
      data: {
        id: generatePrefixedId('PAY'),
        driverId: driver.id,
        walletId: wallet.id,
        amountInr: reqAmount.toFixed(2),
        destination: resolvedDestination,
        status: 'pending',
        idempotencyKey: input.idempotencyKey,
      },
    });

    await tx.walletTransaction.create({
      data: {
        id: generatePrefixedId('WTX'),
        walletId: wallet.id,
        userId,
        roleScope: 'captain',
        txType: 'debit',
        category: 'payout',
        title: 'Bank / UPI Payout Withdrawal',
        subtitle: resolvedDestination,
        amountInr: reqAmount.toFixed(2),
        balanceBeforeInr: before.toFixed(2),
        balanceAfterInr: after.toFixed(2),
        status: 'pending',
        referenceId: payout.id,
        idempotencyKey: `payout:${input.idempotencyKey}`,
      },
    });

    await tx.financialLedger.create({
      data: {
        id: generatePrefixedId('LED'),
        driverId: driver.id,
        entryType: 'payout_requested',
        accountBucket: 'payout_clearing',
        direction: 'DEBIT',
        amountInr: reqAmount.toFixed(2),
        referenceId: payout.id,
        idempotencyKey: `led:payout:${input.idempotencyKey}`,
        notes: `Pending settlement to ${resolvedDestination}`,
      },
    });

    await tx.notification.create({
      data: {
        id: generatePrefixedId('NTF'),
        userId,
        roleScope: 'captain',
        kind: 'payment',
        title: 'Payout Request Submitted',
        body: `Withdrawal of ₹${reqAmount.toFixed(2)} to ${resolvedDestination} is pending settlement.`,
      },
    });

    return payout;
  });

  emitToDriver(driver.id, 'wallet:payout_requested', {
    payoutId: created.id,
    amountInr: moneyNumber(created.amountInr),
    status: created.status,
  });

  const serializedPayout = {
    ...created,
    amountInr: moneyNumber(created.amountInr),
    requestedAtIso: created.requestedAt.toISOString(),
  };

  return {
    idempotent: false,
    duplicatePrevented: false,
    payout: serializedPayout,
    payoutRequest: serializedPayout,
  };
}

export async function listPayouts(
  userId: string,
  query: { page?: unknown; limit?: unknown; status?: string }
) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  const pagination = parsePagination(query);
  const where = {
    driverId: driver.id,
    ...(query.status ? { status: query.status } : {}),
  };
  const [total, items] = await Promise.all([
    prisma.payoutRequest.count({ where }),
    prisma.payoutRequest.findMany({
      where,
      orderBy: { requestedAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
  ]);
  return buildPaginatedResponse(
    items.map((p) => ({
      ...p,
      amountInr: moneyNumber(p.amountInr),
      requestedAtIso: p.requestedAt.toISOString(),
      settledAtIso: p.settledAt?.toISOString() ?? null,
    })),
    total,
    pagination
  );
}

export async function listDriverPassPayments(userId: string) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  const payments = await prisma.passPayment.findMany({
    where: { driverId: driver.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return {
    payments: payments.map((p) => ({
      ...p,
      amountInr: moneyNumber(p.amountInr),
      createdAtIso: p.createdAt.toISOString(),
    })),
  };
}

export async function getFinancialSummary(userId: string) {
  const [daily, weekly, monthly, lifetime, wallet] = await Promise.all([
    getEarningsSummary(userId, 'daily'),
    getEarningsSummary(userId, 'weekly'),
    getEarningsSummary(userId, 'monthly'),
    getEarningsSummary(userId, 'lifetime'),
    getDriverWallet(userId),
  ]);

  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  const activeAccessPass = await prisma.driverPass.findFirst({
    where: {
      driverId: driver.id,
      passCategory: 'access_pass',
      assignmentStatus: 'active',
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  return {
    wallet,
    activeAccessPass: activeAccessPass
      ? {
          id: activeAccessPass.id,
          pricePaidInr: moneyNumber(activeAccessPass.pricePaidInr),
          activatedAtIso: activeAccessPass.activatedAt?.toISOString() ?? null,
          expiresAtIso: activeAccessPass.expiresAt?.toISOString() ?? null,
        }
      : null,
    periods: {
      daily: { tripsCount: daily.tripsCount, netEarningsInr: daily.netEarningsInr },
      weekly: { tripsCount: weekly.tripsCount, netEarningsInr: weekly.netEarningsInr },
      monthly: { tripsCount: monthly.tripsCount, netEarningsInr: monthly.netEarningsInr },
      lifetime: {
        tripsCount: lifetime.tripsCount,
        grossFareInr: lifetime.grossFareInr,
        platformCommissionInr: lifetime.platformCommissionInr,
        incentivesInr: lifetime.incentivesInr,
        netEarningsInr: lifetime.netEarningsInr,
      },
    },
  };
}

export async function getRateCard() {
  const prisma = getPrisma();
  const configs = await prisma.pricingConfig.findMany({
    where: { isActive: true },
    orderBy: { vehicleCategory: 'asc' },
  });

  return {
    rateCards: configs.map((c) => {
      const meta =
        VEHICLE_PRICING_CATALOG[c.vehicleCategory as keyof typeof VEHICLE_PRICING_CATALOG];
      return {
        vehicleCategory: c.vehicleCategory,
        displayName: meta?.name ?? c.vehicleCategory,
        cityCode: c.cityCode,
        baseFareInr: Number(c.baseFareInr),
        baseDistanceKm: Number(c.baseDistanceKm),
        perKmRateInr: Number(c.perKmRateInr),
        perMinuteRateInr: Number(c.perMinuteRateInr),
        minimumFareInr: Number(c.minimumFareInr),
        waitingChargePerMinInr: Number(c.waitingChargePerMinInr),
        freeWaitingMinutes: c.freeWaitingMinutes,
        commissionPercent: Number(c.commissionPercent),
        driverTakeHomePercent: Number(d(100).minus(d(c.commissionPercent))),
        cancellationFeeInr: Number(c.cancellationFeeInr),
        cancellationFreeWaitMins: c.cancellationFreeWaitMins,
        accessPassFeeInr: Number(c.accessPassFeeInr),
        accessPassDurationMode: c.accessPassDurationMode,
        accessPassAppliesToPassRides: c.accessPassAppliesToPassRides,
        passRideIncentiveDefaultInr: Number(c.passRideIncentiveDefaultInr),
        nightChargePercent: Number(c.nightChargePercent),
        nightWindowStart: c.nightWindowStart,
        nightWindowEnd: c.nightWindowEnd,
      };
    }),
  };
}

export async function activateAccessPass(userId: string, idempotencyKey?: string) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  const now = new Date();

  const existingActive = await prisma.driverPass.findFirst({
    where: {
      driverId: driver.id,
      passCategory: 'access_pass',
      assignmentStatus: 'active',
      expiresAt: { gt: now },
    },
  });
  if (existingActive) {
    throw new ConflictError(
      'An active ₹0 Commission Access Pass is already running.',
      { expiresAtIso: existingActive.expiresAt?.toISOString() },
      'ACCESS_PASS_ALREADY_ACTIVE'
    );
  }

  const cfg =
    (await prisma.pricingConfig.findUnique({ where: { vehicleCategory: 'bike' } })) ??
    (await prisma.pricingConfig.findFirst());
  const fee = d(cfg?.accessPassFeeInr ?? '29.00');
  const durationMode = cfg?.accessPassDurationMode ?? 'end_of_day';

  const expiresAt =
    durationMode === 'rolling_24h'
      ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
      : (() => {
          const eod = new Date(now);
          eod.setHours(23, 59, 59, 999);
          return eod;
        })();

  const result = await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({
      where: { userId_accountScope: { userId, accountScope: 'captain' } },
    });
    if (!wallet || d(wallet.balanceInr).lt(fee)) {
      throw new BadRequestError(
        `Insufficient wallet balance to activate Access Pass (₹${fee.toFixed(2)}).`,
        undefined,
        'INSUFFICIENT_WALLET_BALANCE'
      );
    }

    const before = d(wallet.balanceInr);
    const after = before.minus(fee);
    await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceInr: after.toFixed(2) },
    });

    const driverPass = await tx.driverPass.create({
      data: {
        id: generatePrefixedId('AP'),
        driverId: driver.id,
        passCategory: 'access_pass',
        assignmentStatus: 'active',
        pricePaidInr: fee.toFixed(2),
        acceptedAt: now,
        activatedAt: now,
        expiresAt,
      },
    });

    await tx.passPayment.create({
      data: {
        id: generatePrefixedId('PPAY'),
        driverId: driver.id,
        paymentKind: 'driver_access_pass',
        amountInr: fee.toFixed(2),
        status: 'completed',
        referenceId: driverPass.id,
      },
    });

    await tx.walletTransaction.create({
      data: {
        id: generatePrefixedId('WTX'),
        walletId: wallet.id,
        userId,
        roleScope: 'captain',
        txType: 'debit',
        category: 'access_pass',
        title: '₹0 Commission Access Pass Activated',
        subtitle: durationMode === 'rolling_24h' ? 'Valid 24 hours' : 'Valid until 11:59 PM today',
        amountInr: fee.toFixed(2),
        balanceBeforeInr: before.toFixed(2),
        balanceAfterInr: after.toFixed(2),
        status: 'completed',
        referenceId: driverPass.id,
        idempotencyKey: idempotencyKey ?? null,
      },
    });

    await tx.financialLedger.create({
      data: {
        id: generatePrefixedId('LED'),
        driverId: driver.id,
        entryType: 'access_pass_purchase',
        accountBucket: 'platform_revenue',
        direction: 'CREDIT',
        amountInr: fee.toFixed(2),
        referenceId: driverPass.id,
        idempotencyKey: idempotencyKey ? `led:${idempotencyKey}` : null,
      },
    });

    return { driverPass, walletBalanceAfterInr: moneyNumber(after) };
  });

  return {
    activated: true,
    active: true,
    accessPass: {
      id: result.driverPass.id,
      pricePaidInr: moneyNumber(result.driverPass.pricePaidInr),
      durationMode,
      activatedAtIso: result.driverPass.activatedAt?.toISOString() ?? null,
      expiresAtIso: result.driverPass.expiresAt?.toISOString() ?? null,
    },
    walletBalanceInr: result.walletBalanceAfterInr,
  };
}
