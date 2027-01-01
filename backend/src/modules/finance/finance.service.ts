import { VEHICLE_PRICING_CATALOG } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { emitToDriver, emitToUser } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';
import {
  createRazorpayXContact,
  createRazorpayXFundAccount,
  createRazorpayXPayout,
  fetchRazorpayXPayout,
  isRazorpayXConfigured,
  type RazorpayXPayoutResponse,
} from '../payments/razorpay.client.js';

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
    include: {
      user: { select: { fullName: true, email: true, phone: true } },
      payoutAccounts: { orderBy: { createdAt: 'desc' }, take: 5 },
    },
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

  if (isRazorpayXConfigured()) {
    try {
      const contactId =
        driver.payoutAccounts?.find((a) => a.gatewayContactId)?.gatewayContactId ??
        (
          await createRazorpayXContact({
            name: created.holderName,
            email: driver.user.email,
            contact: driver.user.phone,
            referenceId: driver.id,
          })
        ).id;

      const fundAcc = await createRazorpayXFundAccount({
        contactId,
        accountType: input.accountType,
        holderName: created.holderName,
        upiId: created.upiId,
        accountNumber: created.accountNumber,
        ifscCode: created.ifscCode,
      });

      const updated = await prisma.payoutAccount.update({
        where: { id: created.id },
        data: {
          gatewayContactId: contactId,
          gatewayFundAccountId: fundAcc.id,
        },
      });
      return updated;
    } catch {
      // Fall back cleanly if RazorpayX validation is deferred until payout initiation
    }
  }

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

async function ensureRazorpayXFundAccountForPayout(
  driver: {
    id: string;
    user: { fullName: string; email: string | null; phone: string | null };
  },
  account: {
    id: string;
    accountType: string;
    holderName: string;
    upiId: string | null;
    accountNumber: string | null;
    ifscCode: string | null;
    gatewayContactId: string | null;
    gatewayFundAccountId: string | null;
  }
): Promise<{ contactId: string; fundAccountId: string }> {
  if (account.gatewayContactId && account.gatewayFundAccountId) {
    return {
      contactId: account.gatewayContactId,
      fundAccountId: account.gatewayFundAccountId,
    };
  }

  const prisma = getPrisma();
  let contactId = account.gatewayContactId;
  if (!contactId) {
    const existingWithContact = await prisma.payoutAccount.findFirst({
      where: { driverId: driver.id, gatewayContactId: { not: null } },
      select: { gatewayContactId: true },
    });
    if (existingWithContact?.gatewayContactId) {
      contactId = existingWithContact.gatewayContactId;
    } else {
      const contact = await createRazorpayXContact({
        name: account.holderName || driver.user.fullName,
        email: driver.user.email,
        contact: driver.user.phone,
        referenceId: driver.id,
      });
      contactId = contact.id;
    }
  }

  let fundAccountId = account.gatewayFundAccountId;
  if (!fundAccountId) {
    const fundAcc = await createRazorpayXFundAccount({
      contactId,
      accountType: account.accountType === 'bank' ? 'bank' : 'upi',
      holderName: account.holderName || driver.user.fullName,
      upiId: account.upiId,
      accountNumber: account.accountNumber,
      ifscCode: account.ifscCode,
    });
    fundAccountId = fundAcc.id;
  }

  await prisma.payoutAccount.update({
    where: { id: account.id },
    data: {
      gatewayContactId: contactId,
      gatewayFundAccountId: fundAccountId,
    },
  });

  return { contactId, fundAccountId };
}

function mapRazorpayXPayoutStatus(
  rzpStatus: string
): 'processing' | 'completed' | 'failed' {
  if (rzpStatus === 'processed') return 'completed';
  if (rzpStatus === 'reversed' || rzpStatus === 'cancelled' || rzpStatus === 'rejected') {
    return 'failed';
  }
  return 'processing';
}

async function refundFailedPayoutTransaction(payoutId: string, failureReason: string) {
  const prisma = getPrisma();
  const payout = await prisma.payoutRequest.findUnique({ where: { id: payoutId } });
  if (!payout || payout.status === 'failed' || payout.status === 'completed') {
    return payout;
  }

  const now = new Date();
  const amountDec = d(payout.amountInr);
  const updatedPayout = await prisma.$transaction(async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { id: payout.walletId } });
    if (wallet) {
      const before = d(wallet.balanceInr);
      const after = before.plus(amountDec);
      const rawPending = d(wallet.pendingInr).minus(amountDec);
      const nextPending = rawPending.lt(0) ? d(0) : rawPending;

      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balanceInr: after.toFixed(2),
          pendingInr: nextPending.toFixed(2),
          transfersUsedToday: Math.max(0, wallet.transfersUsedToday - 1),
        },
      });

      const refundKey = `payout_refund:${payout.id}`;
      const existingRefund = await tx.walletTransaction.findUnique({
        where: { idempotencyKey: refundKey },
      });
      if (!existingRefund) {
        await tx.walletTransaction.create({
          data: {
            id: generatePrefixedId('WTX'),
            walletId: wallet.id,
            userId: wallet.userId,
            roleScope: 'captain',
            txType: 'credit',
            category: 'refund',
            title: 'Payout Reversed / Refunded',
            subtitle: failureReason,
            amountInr: amountDec.toFixed(2),
            balanceBeforeInr: before.toFixed(2),
            balanceAfterInr: after.toFixed(2),
            status: 'completed',
            referenceId: payout.id,
            idempotencyKey: refundKey,
          },
        });
      }

      await tx.walletTransaction.updateMany({
        where: { referenceId: payout.id, category: 'payout' },
        data: { status: 'failed' },
      });

      await tx.financialLedger.create({
        data: {
          id: generatePrefixedId('LED'),
          driverId: payout.driverId,
          entryType: 'payout_failed_refund',
          accountBucket: 'payout_clearing',
          direction: 'CREDIT',
          amountInr: amountDec.toFixed(2),
          referenceId: payout.id,
          idempotencyKey: `led:payout_refund:${payout.id}`,
          notes: failureReason,
        },
      });

      await tx.notification.create({
        data: {
          id: generatePrefixedId('NTF'),
          userId: wallet.userId,
          roleScope: 'captain',
          kind: 'payment',
          title: 'Payout Failed — Amount Refunded',
          body: `₹${amountDec.toFixed(2)} payout failed (${failureReason}) and was refunded to your Captain Wallet.`,
        },
      });
    }

    return tx.payoutRequest.update({
      where: { id: payout.id },
      data: {
        status: 'failed',
        failureReason,
        settledAt: now,
      },
    });
  });

  emitToDriver(payout.driverId, 'wallet:payout_failed', {
    payoutId: payout.id,
    status: 'failed',
    reason: failureReason,
  });

  if (payout.walletId) {
    const w = await prisma.wallet.findUnique({
      where: { id: payout.walletId },
      select: { userId: true },
    });
    if (w?.userId) {
      void pushNotificationsService
        .sendPushToUser({
          userId: w.userId,
          roleScope: 'captain',
          kind: 'payment',
          title: 'Payout Failed — Amount Refunded',
          body: `₹${amountDec.toFixed(2)} payout failed (${failureReason}) and was refunded to your Captain Wallet.`,
          data: { screen: 'RiderEarnings', payoutId: payout.id },
        })
        .catch(() => {});
    }
  }

  return updatedPayout;
}

export async function reconcilePayoutWithGateway(
  payoutId: string,
  rzpPayout: RazorpayXPayoutResponse
) {
  const prisma = getPrisma();
  const payout = await prisma.payoutRequest.findUnique({ where: { id: payoutId } });
  if (!payout) {
    throw new NotFoundError('Payout request not found.');
  }

  const nextStatus = mapRazorpayXPayoutStatus(rzpPayout.status);
  if (payout.status === 'completed' || payout.status === 'failed') {
    return prisma.payoutRequest.update({
      where: { id: payout.id },
      data: {
        gatewayPayoutId: rzpPayout.id,
        gatewayStatus: rzpPayout.status,
        gatewayMode: rzpPayout.mode,
        ...(rzpPayout.utr ? { gatewayUtr: rzpPayout.utr } : {}),
      },
    });
  }

  if (nextStatus === 'failed') {
    const updatedBase = await prisma.payoutRequest.update({
      where: { id: payout.id },
      data: {
        gatewayPayoutId: rzpPayout.id,
        gatewayStatus: rzpPayout.status,
        gatewayMode: rzpPayout.mode,
        ...(rzpPayout.utr ? { gatewayUtr: rzpPayout.utr } : {}),
      },
    });
    const refunded = await refundFailedPayoutTransaction(
      updatedBase.id,
      rzpPayout.failure_reason || `RazorpayX payout ${rzpPayout.status}`
    );
    return refunded ?? updatedBase;
  }

  if (nextStatus === 'completed') {
    const now = new Date();
    const amountDec = d(payout.amountInr);
    const updated = await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { id: payout.walletId } });
      if (wallet) {
        const rawPending = d(wallet.pendingInr).minus(amountDec);
        const nextPending = rawPending.lt(0) ? d(0) : rawPending;
        await tx.wallet.update({
          where: { id: wallet.id },
          data: {
            pendingInr: nextPending.toFixed(2),
            lifetimeWithdrawnInr: d(wallet.lifetimeWithdrawnInr).plus(amountDec).toFixed(2),
          },
        });
        await tx.walletTransaction.updateMany({
          where: { referenceId: payout.id, category: 'payout' },
          data: { status: 'completed' },
        });
        await tx.financialLedger.create({
          data: {
            id: generatePrefixedId('LED'),
            driverId: payout.driverId,
            entryType: 'payout_settled',
            accountBucket: 'payout_clearing',
            direction: 'CREDIT',
            amountInr: amountDec.toFixed(2),
            referenceId: rzpPayout.id,
            idempotencyKey: `led:payout_settled:${payout.id}`,
            notes: `RazorpayX ${rzpPayout.mode} settled${rzpPayout.utr ? ` (UTR ${rzpPayout.utr})` : ''}`,
          },
        });
        await tx.notification.create({
          data: {
            id: generatePrefixedId('NTF'),
            userId: wallet.userId,
            roleScope: 'captain',
            kind: 'payment',
            title: 'Bank / UPI Payout Settled',
            body: `₹${amountDec.toFixed(2)} transferred via ${rzpPayout.mode}${rzpPayout.utr ? ` • UTR ${rzpPayout.utr}` : ''}.`,
          },
        });
      }

      return tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          status: 'completed',
          gatewayPayoutId: rzpPayout.id,
          gatewayStatus: rzpPayout.status,
          gatewayMode: rzpPayout.mode,
          gatewayUtr: rzpPayout.utr ?? null,
          settledAt: now,
        },
      });
    });

    emitToDriver(payout.driverId, 'wallet:payout_processed', {
      payoutId: updated.id,
      status: 'completed',
      utr: updated.gatewayUtr,
    });
    const drv = await prisma.driver.findUnique({
      where: { id: payout.driverId },
      select: { userId: true },
    });
    if (drv?.userId) {
      void pushNotificationsService
        .sendPushToUser({
          userId: drv.userId,
          roleScope: 'captain',
          kind: 'payment',
          title: 'Bank / UPI Payout Settled',
          body: `₹${amountDec.toFixed(2)} transferred via ${rzpPayout.mode}${rzpPayout.utr ? ` • UTR ${rzpPayout.utr}` : ''}.`,
          data: { screen: 'RiderEarnings', payoutId: updated.id },
        })
        .catch(() => {});
    }
    return updated;
  }

  // processing / queued
  return prisma.payoutRequest.update({
    where: { id: payout.id },
    data: {
      status: 'processing',
      gatewayPayoutId: rzpPayout.id,
      gatewayStatus: rzpPayout.status,
      gatewayMode: rzpPayout.mode,
      gatewayUtr: rzpPayout.utr ?? null,
    },
  });
}

export async function requestPayout(
  userId: string,
  input: {
    amountInr: number;
    destination?: string;
    destinationLabel?: string;
    payoutAccountId?: string;
    idempotencyKey: string;
  }
) {
  const prisma = getPrisma();
  const driver = await prisma.driver.findUnique({
    where: { userId },
    include: {
      user: { select: { fullName: true, email: true, phone: true } },
    },
  });
  if (!driver) {
    throw new NotFoundError('Driver profile not found.');
  }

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

  let resolvedDestination =
    input.destination?.trim() || input.destinationLabel?.trim() || '';
  let resolvedAccount = input.payoutAccountId
    ? await prisma.payoutAccount.findFirst({
        where: { id: input.payoutAccountId, driverId: driver.id },
      })
    : null;

  if (!resolvedAccount && !resolvedDestination) {
    resolvedAccount = await prisma.payoutAccount.findFirst({
      where: { driverId: driver.id, isPrimary: true },
    });
    if (!resolvedAccount) {
      throw new BadRequestError('Link a bank account or UPI ID before requesting payout.');
    }
    resolvedDestination = resolvedAccount.accountLabel;
  } else if (!resolvedAccount && resolvedDestination) {
    const normalizedDest = resolvedDestination.replace(/^UPI\s*•\s*/i, '').trim();
    resolvedAccount = await prisma.payoutAccount.findFirst({
      where: {
        driverId: driver.id,
        OR: [{ upiId: normalizedDest }, { accountLabel: resolvedDestination }],
      },
    });
    if (!resolvedAccount && isRazorpayXConfigured() && normalizedDest.includes('@')) {
      resolvedAccount = await prisma.payoutAccount.create({
        data: {
          id: generatePrefixedId('PA'),
          driverId: driver.id,
          accountType: 'upi',
          accountLabel: `UPI • ${normalizedDest}`,
          holderName: driver.user.fullName,
          upiId: normalizedDest,
          isPrimary: false,
          isVerified: true,
        },
      });
    }
  } else if (resolvedAccount && !resolvedDestination) {
    resolvedDestination = resolvedAccount.accountLabel;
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

  let finalPayout = created;
  let gatewayModeUsed: 'razorpayx' | 'manual_pending' = 'manual_pending';

  if (isRazorpayXConfigured() && resolvedAccount) {
    try {
      const { fundAccountId } = await ensureRazorpayXFundAccountForPayout(
        driver,
        resolvedAccount
      );
      const rzpPayout = await createRazorpayXPayout({
        fundAccountId,
        amountPaise: Math.round(reqAmount.mul(100).toNumber()),
        mode: resolvedAccount.accountType === 'upi' ? 'UPI' : 'IMPS',
        referenceId: created.id,
        narration: `Ultra Rapido ${driver.captainCode || created.id}`,
        idempotencyKey: input.idempotencyKey,
      });
      finalPayout = await reconcilePayoutWithGateway(created.id, rzpPayout);
      gatewayModeUsed = 'razorpayx';
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : 'RazorpayX payout request failed.';
      await refundFailedPayoutTransaction(created.id, reason);
      throw err;
    }
  }

  emitToDriver(driver.id, 'wallet:payout_requested', {
    payoutId: finalPayout.id,
    amountInr: moneyNumber(finalPayout.amountInr),
    status: finalPayout.status,
    gatewayStatus: finalPayout.gatewayStatus ?? null,
    gatewayUtr: finalPayout.gatewayUtr ?? null,
  });
  emitToUser(userId, 'wallet:updated', {
    roleScope: 'captain',
    payoutId: finalPayout.id,
  });
  void pushNotificationsService
    .sendPushToUser({
      userId,
      roleScope: 'captain',
      kind: 'payment',
      title: 'Payout Request Submitted',
      body: `Withdrawal of ₹${reqAmount.toFixed(2)} to ${resolvedDestination} is pending settlement.`,
      data: { screen: 'RiderEarnings', payoutId: finalPayout.id },
    })
    .catch(() => {});

  const serializedPayout = {
    ...finalPayout,
    amountInr: moneyNumber(finalPayout.amountInr),
    requestedAtIso: finalPayout.requestedAt.toISOString(),
    settledAtIso: finalPayout.settledAt?.toISOString() ?? null,
  };

  return {
    idempotent: false,
    duplicatePrevented: false,
    gatewayMode: gatewayModeUsed,
    payout: serializedPayout,
    payoutRequest: serializedPayout,
  };
}

export async function syncPayoutStatus(userId: string, payoutId: string) {
  const prisma = getPrisma();
  const driver = await getDriverOrThrow(userId);
  const payout = await prisma.payoutRequest.findFirst({
    where: { id: payoutId, driverId: driver.id },
  });
  if (!payout) {
    throw new NotFoundError('Payout request not found.');
  }

  if (!payout.gatewayPayoutId || !isRazorpayXConfigured()) {
    return {
      synced: false,
      payout: {
        ...payout,
        amountInr: moneyNumber(payout.amountInr),
        requestedAtIso: payout.requestedAt.toISOString(),
        settledAtIso: payout.settledAt?.toISOString() ?? null,
      },
    };
  }

  const rzpPayout = await fetchRazorpayXPayout(payout.gatewayPayoutId);
  const updated = await reconcilePayoutWithGateway(payout.id, rzpPayout);
  return {
    synced: true,
    payout: {
      ...updated,
      amountInr: moneyNumber(updated.amountInr),
      requestedAtIso: updated.requestedAt.toISOString(),
      settledAtIso: updated.settledAt?.toISOString() ?? null,
    },
  };
}

export async function applyRazorpayXPayoutWebhook(
  _event: string,
  payoutEntity: {
    id: string;
    status: string;
    utr?: string | null;
    failure_reason?: string | null;
    reference_id?: string | null;
  }
) {
  const prisma = getPrisma();
  const payout = await prisma.payoutRequest.findFirst({
    where: {
      OR: [
        { gatewayPayoutId: payoutEntity.id },
        ...(payoutEntity.reference_id ? [{ id: payoutEntity.reference_id }] : []),
      ],
    },
  });
  if (!payout) {
    return null;
  }

  return reconcilePayoutWithGateway(payout.id, {
    id: payoutEntity.id,
    entity: 'payout',
    fund_account_id: '',
    amount: Math.round(moneyNumber(payout.amountInr) * 100),
    currency: 'INR',
    mode: payout.gatewayMode || 'IMPS',
    purpose: 'payout',
    status: payoutEntity.status as RazorpayXPayoutResponse['status'],
    utr: payoutEntity.utr ?? null,
    failure_reason: payoutEntity.failure_reason ?? null,
    reference_id: payoutEntity.reference_id ?? payout.id,
  });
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
