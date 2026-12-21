import crypto from 'node:crypto';
import { Decimal as Dec } from 'decimal.js';
import { getPrisma } from '../../db/prisma.js';
import { d, moneyNumber, moneyString, roundMoney } from '../../utils/decimal.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';
import { emitToDriver } from '../../realtime/socket.js';
import { fareEngineService } from './fareEngine.service.js';

export const financeService = {
  async getEarningsSummary(driverId: string, range: 'all' | 'daily' | 'weekly' | 'monthly') {
    const now = new Date();
    let since: Date | undefined;
    if (range === 'daily') {
      since = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (range === 'weekly') {
      since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === 'monthly') {
      since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const prisma = getPrisma();
    const earnings = await prisma.driverEarning.findMany({
      where: {
        driverId,
        ...(since ? { earnedAt: { gte: since } } : {}),
      },
      orderBy: { earnedAt: 'desc' },
    });

    const driver = await prisma.driver.findUnique({
      where: { userId: driverId },
      select: { activeAccessPassExpiresAt: true, totalDistanceKm: true },
    });

    const totals = earnings.reduce(
      (acc, e) => ({
        gross: acc.gross.plus(d(e.grossFareInr)),
        commission: acc.commission.plus(d(e.platformCommissionInr)),
        bonus: acc.bonus.plus(d(e.bonusInr)),
        incentive: acc.incentive.plus(d(e.incentiveInr)),
        adjustment: acc.adjustment.plus(d(e.adjustmentInr)),
        net: acc.net.plus(d(e.netEarningInr)),
      }),
      {
        gross: d(0),
        commission: d(0),
        bonus: d(0),
        incentive: d(0),
        adjustment: d(0),
        net: d(0),
      }
    );

    const accessPassActive = Boolean(
      driver?.activeAccessPassExpiresAt && driver.activeAccessPassExpiresAt.getTime() > Date.now()
    );

    return {
      range,
      tripsCount: earnings.filter((e) => e.earningType === 'ride' || e.earningType === 'pass_ride').length,
      grossFareInr: moneyNumber(totals.gross),
      platformCommissionInr: moneyNumber(totals.commission),
      bonusesInr: moneyNumber(totals.bonus),
      incentivesInr: moneyNumber(totals.incentive),
      adjustmentsInr: moneyNumber(totals.adjustment),
      netEarningsInr: moneyNumber(totals.net),
      accessPassActive,
      accessPassExpiresAtIso: driver?.activeAccessPassExpiresAt?.toISOString() ?? null,
      entries: earnings.slice(0, 20),
    };
  },

  async listOrders(
    driverId: string,
    filters: {
      vehicle?: string;
      status?: string;
      q?: string;
      from?: string;
      to?: string;
      page?: unknown;
      limit?: unknown;
    }
  ) {
    const params = parsePagination(filters);
    const prisma = getPrisma();

    const dateFilter: Record<string, Date> = {};
    if (filters.from) dateFilter.gte = new Date(filters.from);
    if (filters.to) dateFilter.lte = new Date(filters.to);

    const where: Record<string, unknown> = {
      assignedDriverId: driverId,
      status: filters.status ? filters.status : { in: ['completed', 'cancelled'] },
      ...(filters.vehicle && filters.vehicle !== 'All'
        ? { vehicleCategory: filters.vehicle.toLowerCase() }
        : {}),
      ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {}),
      ...(filters.q
        ? {
            OR: [
              { orderCode: { contains: filters.q, mode: 'insensitive' } },
              { pickupAddress: { contains: filters.q, mode: 'insensitive' } },
              { dropAddress: { contains: filters.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rides, total] = await Promise.all([
      prisma.ride.findMany({
        where,
        include: {
          fareBreakdown: true,
          earnings: { where: { driverId } },
        },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.limit,
      }),
      prisma.ride.count({ where }),
    ]);

    const items = rides.map((r) => {
      const earning = r.earnings[0];
      return {
        id: r.id,
        orderCode: r.orderCode,
        vehicleCategory: r.vehicleCategory,
        bookingType: r.bookingType,
        pickupAddress: r.pickupAddress,
        dropAddress: r.dropAddress,
        distanceKm: Number(r.actualDistanceKm ?? r.estimatedDistanceKm),
        durationMins: r.actualDurationMins ?? r.estimatedDurationMins,
        paymentMode: r.paymentMode,
        status: r.status,
        baseFareInr: r.fareBreakdown ? moneyNumber(r.fareBreakdown.baseFareInr) : moneyNumber(r.finalFareInr ?? r.estimatedFareInr),
        bonusInr: earning ? moneyNumber(d(earning.bonusInr).plus(d(earning.incentiveInr))) : 0,
        platformFeeInr: earning ? moneyNumber(earning.platformCommissionInr) : 0,
        netEarningInr: earning ? moneyNumber(earning.netEarningInr) : 0,
        fareBreakdown: r.fareBreakdown,
        cancelReason: r.cancelReason,
        createdAtIso: r.createdAt.toISOString(),
        completedAtIso: r.completedAt?.toISOString() ?? null,
      };
    });

    return buildPaginatedResponse(items, total, params);
  },

  async getWalletAndPayoutAccounts(driverId: string) {
    const prisma = getPrisma();
    const [wallet, accounts] = await Promise.all([
      prisma.wallet.findUnique({ where: { driverId } }),
      prisma.payoutAccount.findMany({
        where: { driverId },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);
    if (!wallet) throw new NotFoundError('Driver wallet not found.');

    return {
      walletId: wallet.id,
      balanceInr: moneyNumber(wallet.balanceInr),
      pendingBalanceInr: moneyNumber(wallet.pendingBalanceInr),
      currency: wallet.currency,
      minimumWithdrawalInr: 100,
      linkedPayoutAccountLabel: accounts.find((a) => a.isDefault)?.label ?? accounts[0]?.label ?? null,
      payoutAccounts: accounts.map((a) => ({
        id: a.id,
        accountType: a.accountType,
        label: a.label,
        bankName: a.bankName,
        accountNumberMasked: a.accountNumberMasked,
        ifscCode: a.ifscCode,
        upiId: a.upiId,
        isDefault: a.isDefault,
        verificationStatus: a.verificationStatus,
      })),
    };
  },

  async addPayoutAccount(
    driverId: string,
    input: {
      accountType: 'bank' | 'upi';
      accountHolderName?: string;
      bankName?: string;
      accountNumber?: string;
      ifscCode?: string;
      upiId?: string;
      isDefault?: boolean;
    }
  ) {
    if (input.accountType === 'bank' && (!input.accountNumber || !input.ifscCode)) {
      throw new BadRequestError('Bank account number and IFSC code are required.');
    }
    if (input.accountType === 'upi' && !input.upiId) {
      throw new BadRequestError('UPI ID is required for UPI payout accounts.');
    }

    const tail = input.accountNumber ? input.accountNumber.slice(-4) : '';
    const label =
      input.accountType === 'bank'
        ? `${input.bankName ?? 'Bank Account'} ••${tail}`
        : input.upiId!;

    return getPrisma().$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.payoutAccount.updateMany({
          where: { driverId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.payoutAccount.create({
        data: {
          driverId,
          accountType: input.accountType,
          label,
          accountHolderName: input.accountHolderName ?? null,
          bankName: input.bankName ?? null,
          accountNumberMasked: tail ? `••••••${tail}` : null,
          accountNumberHash: input.accountNumber ? crypto.createHash('sha256').update(input.accountNumber).digest('hex') : null,
          ifscCode: input.ifscCode?.toUpperCase() ?? null,
          upiId: input.upiId ?? null,
          isDefault: input.isDefault ?? false,
          verificationStatus: 'verified',
        },
      });
    });
  },

  async listWalletTransactions(
    driverId: string,
    query: { status?: string; txType?: string; page?: unknown; limit?: unknown }
  ) {
    const params = parsePagination(query);
    const where: Record<string, unknown> = {
      driverId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.txType ? { txType: query.txType } : {}),
    };
    const prisma = getPrisma();
    const [items, total] = await Promise.all([
      prisma.walletTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.limit,
      }),
      prisma.walletTransaction.count({ where }),
    ]);

    return buildPaginatedResponse(
      items.map((t) => ({
        ...t,
        amountInr: moneyNumber(t.amountInr),
        balanceBeforeInr: moneyNumber(t.balanceBeforeInr),
        balanceAfterInr: moneyNumber(t.balanceAfterInr),
      })),
      total,
      params
    );
  },

  async requestPayout(
    driverId: string,
    input: {
      amountInr: number;
      payoutAccountId?: string;
      destinationLabel?: string;
      idempotencyKey: string;
    }
  ) {
    const amount = roundMoney(input.amountInr);
    if (amount.lt(100)) {
      throw new BadRequestError('Minimum withdrawal amount is ₹100.00.');
    }

    const prisma = getPrisma();
    // Idempotency check
    const existing = await prisma.payoutRequest.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      return {
        duplicatePrevented: true,
        payoutRequest: {
          ...existing,
          amountInr: moneyNumber(existing.amountInr),
        },
      };
    }

    const payout = await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { driverId } });
      if (!wallet) throw new NotFoundError('Wallet not found.');

      const balanceBefore = d(wallet.balanceInr);
      if (balanceBefore.lt(amount)) {
        throw new BadRequestError('Amount exceeds your available wallet balance.');
      }

      const account = input.payoutAccountId
        ? await tx.payoutAccount.findFirst({
            where: { id: input.payoutAccountId, driverId },
          })
        : await tx.payoutAccount.findFirst({
            where: { driverId, isDefault: true },
          });

      const destinationLabel = input.destinationLabel ?? account?.label ?? 'Registered Bank/UPI';
      const balanceAfter = roundMoney(balanceBefore.minus(amount));
      const nextPending = roundMoney(d(wallet.pendingBalanceInr).plus(amount));

      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balanceInr: moneyString(balanceAfter),
          pendingBalanceInr: moneyString(nextPending),
        },
      });

      const createdPayout = await tx.payoutRequest.create({
        data: {
          driverId,
          walletId: wallet.id,
          payoutAccountId: account?.id ?? null,
          amountInr: moneyString(amount),
          destinationLabel,
          status: 'pending',
          idempotencyKey: input.idempotencyKey,
        },
      });

      const refCode = createdPayout.id.slice(-6).toUpperCase();
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          driverId,
          txType: 'debit',
          category: 'payout',
          title: `Withdrawal to ${destinationLabel}`,
          subtitle: `Pending clearing • Ref #${refCode}`,
          amountInr: moneyString(amount),
          balanceBeforeInr: moneyString(balanceBefore),
          balanceAfterInr: moneyString(balanceAfter),
          status: 'pending',
          referenceId: createdPayout.id,
          idempotencyKey: `wtx-${input.idempotencyKey}`,
        },
      });

      const groupId = crypto.randomUUID();
      await tx.financialLedger.createMany({
        data: [
          {
            entryGroupId: groupId,
            accountSide: 'driver_wallet',
            direction: 'debit',
            amountInr: moneyString(amount),
            referenceType: 'payout_request',
            referenceId: createdPayout.id,
            description: `Payout requested to ${destinationLabel}`,
          },
          {
            entryGroupId: groupId,
            accountSide: 'payout_clearing',
            direction: 'credit',
            amountInr: moneyString(amount),
            referenceType: 'payout_request',
            referenceId: createdPayout.id,
            description: `Payout held in clearing for ${createdPayout.id}`,
          },
        ],
      });

      return createdPayout;
    });

    emitToDriver(driverId, 'wallet:payout_requested', {
      payoutId: payout.id,
      amountInr: moneyNumber(payout.amountInr),
      status: payout.status,
    });

    return {
      duplicatePrevented: false,
      payoutRequest: {
        ...payout,
        amountInr: moneyNumber(payout.amountInr),
      },
    };
  },

  async listPayoutRequests(driverId: string, status?: string) {
    const rows = await getPrisma().payoutRequest.findMany({
      where: { driverId, ...(status ? { status } : {}) },
      orderBy: { requestedAt: 'desc' },
    });
    return rows.map((r) => ({
      ...r,
      amountInr: moneyNumber(r.amountInr),
    }));
  },

  async activateAccessPass(driverId: string, idempotencyKey: string) {
    const prisma = getPrisma();
    const dup = await prisma.passPayment.findUnique({ where: { idempotencyKey } });
    if (dup) {
      const drv = await prisma.driver.findUnique({
        where: { userId: driverId },
        select: { activeAccessPassExpiresAt: true },
      });
      return {
        duplicatePrevented: true,
        active: Boolean(
          drv?.activeAccessPassExpiresAt && drv.activeAccessPassExpiresAt.getTime() > Date.now()
        ),
        expiresAtIso: drv?.activeAccessPassExpiresAt?.toISOString() ?? null,
        feePaidInr: moneyNumber(dup.amountInr),
      };
    }

    const driver = await prisma.driver.findUnique({
      where: { userId: driverId },
      include: { driverVehicles: { where: { isActive: true }, include: { vehicle: true } } },
    });
    if (!driver) throw new NotFoundError('Driver profile not found.');

    if (driver.activeAccessPassExpiresAt && driver.activeAccessPassExpiresAt.getTime() > Date.now()) {
      throw new ConflictError('₹0 Commission Access Pass is already active.');
    }

    const vehicleCategory = driver.driverVehicles[0]?.vehicle.vehicleCategory ?? 'bike';
    const cfg = await fareEngineService.getPricingConfig(vehicleCategory);
    const fee = roundMoney(cfg.accessPassFeeInr);

    const now = new Date();
    const expiresAt =
      cfg.accessPassDurationMode === 'rolling_24h'
        ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
        : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { driverId } });
      if (!wallet || d(wallet.balanceInr).lt(fee)) {
        throw new BadRequestError(
          `Insufficient wallet balance. ₹${moneyString(fee)} is required to activate Access Pass.`
        );
      }

      const before = d(wallet.balanceInr);
      const after = roundMoney(before.minus(fee));

      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balanceInr: moneyString(after) },
      });

      const payment = await tx.passPayment.create({
        data: {
          driverId,
          paymentKind: 'driver_access_pass',
          amountInr: moneyString(fee),
          paymentMethod: 'driver_wallet',
          status: 'completed',
          idempotencyKey,
        },
      });

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          driverId,
          txType: 'debit',
          category: 'access_pass',
          title: '₹0 Commission Access Pass',
          subtitle: `Active until ${expiresAt.toLocaleString('en-IN')}`,
          amountInr: moneyString(fee),
          balanceBeforeInr: moneyString(before),
          balanceAfterInr: moneyString(after),
          status: 'completed',
          referenceId: payment.id,
          idempotencyKey: `wtx-${idempotencyKey}`,
        },
      });

      await tx.driver.update({
        where: { userId: driverId },
        data: { activeAccessPassExpiresAt: expiresAt },
      });

      const groupId = crypto.randomUUID();
      await tx.financialLedger.createMany({
        data: [
          {
            entryGroupId: groupId,
            accountSide: 'driver_wallet',
            direction: 'debit',
            amountInr: moneyString(fee),
            referenceType: 'pass_payment',
            referenceId: payment.id,
            description: 'Driver Access Pass activation fee',
          },
          {
            entryGroupId: groupId,
            accountSide: 'platform_revenue',
            direction: 'credit',
            amountInr: moneyString(fee),
            referenceType: 'pass_payment',
            referenceId: payment.id,
            description: 'Driver Access Pass subscription revenue',
          },
        ],
      });
    });

    return {
      duplicatePrevented: false,
      active: true,
      feePaidInr: moneyNumber(fee),
      durationMode: cfg.accessPassDurationMode,
      appliesToPassRides: cfg.accessPassAppliesToPassRides,
      expiresAtIso: expiresAt.toISOString(),
    };
  },

  async listPassPayments(driverId: string) {
    const rows = await getPrisma().passPayment.findMany({
      where: { driverId },
      include: { refunds: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({ ...r, amountInr: moneyNumber(r.amountInr) }));
  },

  async getFinancialSummary(driverId: string) {
    const [daily, weekly, monthly, lifetime, wallet, payouts] = await Promise.all([
      this.getEarningsSummary(driverId, 'daily'),
      this.getEarningsSummary(driverId, 'weekly'),
      this.getEarningsSummary(driverId, 'monthly'),
      this.getEarningsSummary(driverId, 'all'),
      this.getWalletAndPayoutAccounts(driverId),
      this.listPayoutRequests(driverId),
    ]);

    return {
      wallet,
      earnings: {
        daily: daily.netEarningsInr,
        weekly: weekly.netEarningsInr,
        monthly: monthly.netEarningsInr,
        lifetime: lifetime.netEarningsInr,
        totalPlatformCommissionInr: lifetime.platformCommissionInr,
        totalBonusesAndIncentivesInr: moneyNumber(
          d(lifetime.bonusesInr).plus(d(lifetime.incentivesInr))
        ),
      },
      payoutsSummary: {
        pendingCount: payouts.filter((p) => p.status === 'pending' || p.status === 'approved').length,
        completedCount: payouts.filter((p) => p.status === 'completed').length,
      },
    };
  },

  async getIncentivesOverview(driverId: string) {
    const prisma = getPrisma();
    const [driver, monthly, passUsagesCount] = await Promise.all([
      prisma.driver.findUnique({ where: { userId: driverId } }),
      this.getEarningsSummary(driverId, 'monthly'),
      prisma.passUsage.count({ where: { driverId } }),
    ]);

    const accessPassActive = Boolean(
      driver?.activeAccessPassExpiresAt && driver.activeAccessPassExpiresAt.getTime() > Date.now()
    );

    return {
      incentivesEarnedInr: monthly.incentivesInr,
      referralCode: driver?.referralCode ?? '',
      accessPassActive,
      accessPassExpiresAtIso: driver?.activeAccessPassExpiresAt?.toISOString() ?? null,
      milestones: [
        {
          id: 'daily-15',
          period: 'daily',
          title: 'Daily Ride Milestone',
          targetRides: 15,
          completedRides: Math.min(15, driver?.totalTrips ?? 0),
          rewardInr: 300,
        },
        {
          id: 'weekly-pass-25',
          period: 'weekly',
          title: 'Weekly Ultra Pass Streak',
          targetRides: 25,
          completedRides: Math.min(25, passUsagesCount),
          rewardInr: 1000,
        },
      ],
    };
  },
};
