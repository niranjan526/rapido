import { env } from '../../config/env.js';
import { getPrisma } from '../../db/prisma.js';
import { emitToUser } from '../../realtime/socket.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/errors.js';
import * as financeService from '../finance/finance.service.js';
import * as distancePassService from '../passes/distancePass.service.js';
import * as pushNotificationsService from '../notifications/pushNotifications.service.js';
import * as routePassService from '../passes/routePass.service.js';
import {
  createRazorpayOrder,
  createRazorpayPaymentLink,
  createRazorpayRefund,
  fetchRazorpayPayment,
  fetchRazorpayPaymentLink,
  isRazorpayConfigured,
  isRazorpayXConfigured,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from './razorpay.client.js';
import type { VehicleCategory } from '../../config/catalog.js';

export type GatewayPaymentPurpose =
  | 'wallet_topup'
  | 'distance_pass'
  | 'route_pass'
  | 'ride_payment';

export interface CreateOrderInput {
  purpose: GatewayPaymentPurpose;
  amountInr?: number;
  planId?: string;
  rideId?: string;
  paymentMethod?: string;
  createPaymentLink?: boolean;
  callbackUrl?: string;
  tier?: string;
  vehicleId?: VehicleCategory;
  vehicleCategory?: VehicleCategory;
  kmLimit?: number;
  pickupStop?: string;
  dropStop?: string;
  pickupAddress?: string;
  dropAddress?: string;
  morningTime?: string;
  eveningTime?: string;
}

interface StoredGatewayMetadata {
  planId?: string;
  rideId?: string;
  paymentMethod?: string;
  tier?: string;
  vehicleId?: VehicleCategory;
  vehicleCategory?: VehicleCategory;
  kmLimit?: number;
  pickupStop?: string;
  dropStop?: string;
  pickupAddress?: string;
  dropAddress?: string;
  morningTime?: string;
  eveningTime?: string;
}

export function getPublicPaymentConfig() {
  return {
    provider: 'razorpay' as const,
    enabled: isRazorpayConfigured(),
    keyId: env.RAZORPAY_KEY_ID || null,
    payoutsEnabled: isRazorpayXConfigured(),
    currency: 'INR' as const,
    mode: env.RAZORPAY_KEY_ID.startsWith('rzp_live_') ? ('live' as const) : ('test' as const),
  };
}

export async function createGatewayOrder(userId: string, input: CreateOrderInput) {
  if (!isRazorpayConfigured()) {
    throw new BadRequestError(
      'Razorpay payment gateway is not configured on the server.',
      undefined,
      'PAYMENT_GATEWAY_NOT_CONFIGURED'
    );
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, fullName: true, email: true, phone: true },
  });
  if (!user) {
    throw new NotFoundError('User account not found.');
  }

  let resolvedAmountInr = 0;
  let description = 'Ultra Rapido Payment';

  if (input.purpose === 'wallet_topup') {
    if (!input.amountInr || input.amountInr <= 0 || input.amountInr > 25000) {
      throw new BadRequestError('Top-up amount must be between ₹1 and ₹25,000.');
    }
    resolvedAmountInr = Number(d(input.amountInr).toDecimalPlaces(2));
    description = `Ultra Wallet Top-up (₹${resolvedAmountInr})`;
  } else if (input.purpose === 'distance_pass' || input.purpose === 'route_pass') {
    if (!input.planId) {
      throw new BadRequestError('planId is required to create a pass checkout order.');
    }
    const plan = await prisma.passPlan.findUnique({ where: { id: input.planId } });
    if (!plan || plan.passKind !== input.purpose) {
      throw new NotFoundError('Requested pass plan was not found.');
    }
    resolvedAmountInr = moneyNumber(plan.priceInr);
    description = `${plan.title} Purchase`;
  } else if (input.purpose === 'ride_payment') {
    if (input.rideId) {
      const ride = await prisma.ride.findUnique({ where: { id: input.rideId } });
      if (!ride) {
        throw new NotFoundError('Ride not found.');
      }
      if (ride.customerId && ride.customerId !== userId) {
        throw new ForbiddenError('You cannot initiate payment for another user ride.');
      }
      resolvedAmountInr = moneyNumber(
        ride.finalFareInr ?? ride.uncoveredFareInr ?? ride.estimatedFareInr
      );
      description = `Ride Fare (${ride.orderCode})`;
    } else if (input.amountInr && input.amountInr > 0) {
      resolvedAmountInr = Number(d(input.amountInr).toDecimalPlaces(2));
      description = `Ultra Rapido Ride Payment (₹${resolvedAmountInr})`;
    } else {
      throw new BadRequestError('rideId or valid amountInr is required for ride payment.');
    }
  }

  if (resolvedAmountInr < 1) {
    throw new BadRequestError('Minimum Razorpay checkout amount is ₹1.00.');
  }

  const amountPaise = Math.round(d(resolvedAmountInr).mul(100).toNumber());
  const receipt = generatePrefixedId('RCPT').slice(0, 40);

  const order = await createRazorpayOrder({
    amountPaise,
    currency: 'INR',
    receipt,
    notes: {
      userId,
      purpose: input.purpose,
      ...(input.planId ? { planId: input.planId } : {}),
      ...(input.rideId ? { rideId: input.rideId } : {}),
    },
  });

  let paymentLink: { id: string; short_url: string } | null = null;
  if (input.createPaymentLink) {
    const createdLink = await createRazorpayPaymentLink({
      amountPaise,
      description,
      referenceId: receipt,
      ...(input.callbackUrl ? { callbackUrl: input.callbackUrl } : {}),
      customer: {
        name: user.fullName,
        email: user.email,
        contact: user.phone,
      },
    });
    paymentLink = { id: createdLink.id, short_url: createdLink.short_url };
  }

  const metadata: StoredGatewayMetadata = {
    planId: input.planId,
    rideId: input.rideId,
    paymentMethod: input.paymentMethod ?? 'upi',
    tier: input.tier,
    vehicleId: input.vehicleId,
    vehicleCategory: input.vehicleCategory,
    kmLimit: input.kmLimit,
    pickupStop: input.pickupStop,
    dropStop: input.dropStop,
    pickupAddress: input.pickupAddress,
    dropAddress: input.dropAddress,
    morningTime: input.morningTime,
    eveningTime: input.eveningTime,
  };

  const record = await prisma.gatewayPayment.create({
    data: {
      id: generatePrefixedId('GPAY'),
      userId,
      provider: 'razorpay',
      purpose: input.purpose,
      amountInr: d(resolvedAmountInr).toFixed(2),
      currency: 'INR',
      razorpayOrderId: order.id,
      paymentLinkId: paymentLink?.id ?? null,
      status: 'created',
      referenceId: input.rideId ?? input.planId ?? null,
      metadata: metadata as unknown as object,
    },
  });

  return {
    gatewayPaymentId: record.id,
    provider: 'razorpay' as const,
    keyId: env.RAZORPAY_KEY_ID,
    orderId: order.id,
    amountPaise,
    amountInr: resolvedAmountInr,
    currency: 'INR',
    receipt,
    purpose: input.purpose,
    description,
    paymentLinkId: paymentLink?.id ?? null,
    paymentLinkUrl: paymentLink?.short_url ?? null,
    prefill: {
      name: user.fullName,
      ...(user.email ? { email: user.email } : {}),
      ...(user.phone ? { contact: user.phone } : {}),
    },
  };
}

async function buildIdempotentResult(gatewayPayment: {
  id: string;
  userId: string;
  purpose: string;
  amountInr: unknown;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  referenceId: string | null;
  status: string;
  verifiedAt: Date | null;
}) {
  const prisma = getPrisma();
  const amountInr = moneyNumber(gatewayPayment.amountInr as string);
  let walletBalanceInr: number | undefined;
  if (gatewayPayment.purpose === 'wallet_topup') {
    const wallet = await prisma.wallet.findUnique({
      where: {
        userId_accountScope: { userId: gatewayPayment.userId, accountScope: 'customer' },
      },
    });
    walletBalanceInr = wallet ? moneyNumber(wallet.balanceInr) : 0;
  }

  return {
    verified: true,
    idempotent: true,
    status: gatewayPayment.status,
    gatewayPaymentId: gatewayPayment.id,
    purpose: gatewayPayment.purpose,
    orderId: gatewayPayment.razorpayOrderId,
    paymentId: gatewayPayment.razorpayPaymentId,
    referenceId: gatewayPayment.referenceId,
    amountInr,
    ...(walletBalanceInr !== undefined ? { balanceInr: walletBalanceInr } : {}),
    verifiedAtIso: gatewayPayment.verifiedAt?.toISOString() ?? null,
  };
}

async function fulfillGatewayPayment(
  recordId: string,
  paymentDetails: {
    paymentId: string;
    signature: string | null;
    methodLabel?: string;
  }
) {
  const prisma = getPrisma();
  const current = await prisma.gatewayPayment.findUnique({ where: { id: recordId } });
  if (!current) {
    throw new NotFoundError('Gateway payment record not found.');
  }

  if (current.status === 'captured') {
    return buildIdempotentResult(current);
  }

  const claim = await prisma.gatewayPayment.updateMany({
    where: {
      id: current.id,
      status: { in: ['created', 'authorized', 'failed'] },
    },
    data: {
      status: 'authorized',
      razorpayPaymentId: paymentDetails.paymentId,
      ...(paymentDetails.signature ? { razorpaySignature: paymentDetails.signature } : {}),
    },
  });

  if (claim.count === 0) {
    const refreshed = await prisma.gatewayPayment.findUnique({ where: { id: current.id } });
    if (refreshed?.status === 'captured') {
      return buildIdempotentResult(refreshed);
    }
    throw new BadRequestError('Payment is currently being finalized. Please retry shortly.');
  }

  const meta = (current.metadata ?? {}) as StoredGatewayMetadata;
  const amountDec = d(current.amountInr);
  const amountInr = moneyNumber(amountDec);
  const now = new Date();
  const ledgerKey = `led:rzp:${current.id}`;
  const methodLabel = paymentDetails.methodLabel || meta.paymentMethod || 'Razorpay';

  try {
    if (current.purpose === 'wallet_topup') {
      const txIdempotency = `rzp:${current.id}`;
      const result = await prisma.$transaction(async (tx) => {
        const existingTx = await tx.walletTransaction.findUnique({
          where: { idempotencyKey: txIdempotency },
        });
        let wallet = await tx.wallet.findUnique({
          where: { userId_accountScope: { userId: current.userId, accountScope: 'customer' } },
        });
        if (!wallet) {
          wallet = await tx.wallet.create({
            data: {
              id: generatePrefixedId('WLT'),
              userId: current.userId,
              accountScope: 'customer',
              balanceInr: '0.00',
            },
          });
        }

        if (existingTx) {
          const captured = await tx.gatewayPayment.update({
            where: { id: current.id },
            data: {
              status: 'captured',
              razorpayPaymentId: paymentDetails.paymentId,
              razorpaySignature: paymentDetails.signature ?? current.razorpaySignature,
              referenceId: existingTx.id,
              verifiedAt: now,
            },
          });
          return {
            walletBalanceInr: moneyNumber(wallet.balanceInr),
            transaction: existingTx,
            captured,
          };
        }

        const before = d(wallet.balanceInr);
        const after = before.plus(amountDec);

        const updatedWallet = await tx.wallet.update({
          where: { id: wallet.id },
          data: { balanceInr: after.toFixed(2) },
        });

        const txn = await tx.walletTransaction.create({
          data: {
            id: generatePrefixedId('WTX'),
            walletId: wallet.id,
            userId: current.userId,
            roleScope: 'customer',
            txType: 'credit',
            category: 'topup',
            title: 'Added Money to Wallet',
            subtitle: `Razorpay • ${methodLabel} (${paymentDetails.paymentId})`,
            amountInr: amountDec.toFixed(2),
            balanceBeforeInr: before.toFixed(2),
            balanceAfterInr: after.toFixed(2),
            status: 'completed',
            referenceId: paymentDetails.paymentId,
            idempotencyKey: txIdempotency,
          },
        });

        await tx.financialLedger.create({
          data: {
            id: generatePrefixedId('LED'),
            entryType: 'wallet_topup',
            accountBucket: 'customer_payment',
            direction: 'CREDIT',
            amountInr: amountDec.toFixed(2),
            referenceId: paymentDetails.paymentId,
            idempotencyKey: ledgerKey,
            notes: `Customer wallet top-up (${current.razorpayOrderId})`,
          },
        });

        await tx.notification.create({
          data: {
            id: generatePrefixedId('NTF'),
            userId: current.userId,
            roleScope: 'customer',
            kind: 'payment',
            title: 'Wallet Topped Up',
            body: `₹${amountDec.toFixed(2)} added to your Ultra Wallet via Razorpay.`,
          },
        });

        const captured = await tx.gatewayPayment.update({
          where: { id: current.id },
          data: {
            status: 'captured',
            razorpayPaymentId: paymentDetails.paymentId,
            razorpaySignature: paymentDetails.signature ?? current.razorpaySignature,
            referenceId: txn.id,
            verifiedAt: now,
          },
        });

        return {
          walletBalanceInr: moneyNumber(updatedWallet.balanceInr),
          transaction: txn,
          captured,
        };
      });

      emitToUser(current.userId, 'wallet:updated', {
        roleScope: 'customer',
        balanceInr: result.walletBalanceInr,
        transactionId: result.transaction.id,
      });

      void pushNotificationsService
        .sendPushToUser({
          userId: current.userId,
          roleScope: 'customer',
          kind: 'payment',
          title: 'Wallet Topped Up',
          body: `₹${amountDec.toFixed(2)} added to your Ultra Wallet via Razorpay.`,
          data: { screen: 'WalletTab' },
        })
        .catch(() => {});

      return {
        verified: true,
        idempotent: false,
        status: 'captured',
        gatewayPaymentId: current.id,
        purpose: current.purpose,
        orderId: current.razorpayOrderId,
        paymentId: paymentDetails.paymentId,
        referenceId: result.transaction.id,
        amountInr,
        balanceInr: result.walletBalanceInr,
        transaction: {
          id: result.transaction.id,
          txType: result.transaction.txType,
          category: result.transaction.category,
          title: result.transaction.title,
          subtitle: result.transaction.subtitle,
          amountInr: moneyNumber(result.transaction.amountInr),
          balanceAfterInr: moneyNumber(result.transaction.balanceAfterInr),
          status: result.transaction.status,
          createdAtIso: result.transaction.createdAt.toISOString(),
        },
        verifiedAtIso: now.toISOString(),
      };
    }

    if (current.purpose === 'distance_pass') {
      const pass = await distancePassService.purchaseDistancePass(current.userId, {
        planId: meta.planId!,
        tier: meta.tier,
        vehicleId: meta.vehicleId,
        vehicleCategory: meta.vehicleCategory ?? meta.vehicleId,
        kmLimit: meta.kmLimit,
        paymentMethodId: 'razorpay',
        paymentMethod: 'razorpay',
      });

      await prisma.$transaction([
        prisma.financialLedger.create({
          data: {
            id: generatePrefixedId('LED'),
            entryType: 'distance_pass_gateway_payment',
            accountBucket: 'platform_revenue',
            direction: 'CREDIT',
            amountInr: amountDec.toFixed(2),
            referenceId: pass.id,
            idempotencyKey: ledgerKey,
            notes: `Razorpay Distance Pass payment (${paymentDetails.paymentId})`,
          },
        }),
        prisma.gatewayPayment.update({
          where: { id: current.id },
          data: {
            status: 'captured',
            razorpayPaymentId: paymentDetails.paymentId,
            razorpaySignature: paymentDetails.signature ?? current.razorpaySignature,
            referenceId: pass.id,
            verifiedAt: now,
          },
        }),
      ]);

      return {
        verified: true,
        idempotent: false,
        status: 'captured',
        gatewayPaymentId: current.id,
        purpose: current.purpose,
        orderId: current.razorpayOrderId,
        paymentId: paymentDetails.paymentId,
        referenceId: pass.id,
        amountInr,
        pass,
        verifiedAtIso: now.toISOString(),
      };
    }

    if (current.purpose === 'route_pass') {
      const pass = await routePassService.purchaseRoutePass(current.userId, {
        planId: meta.planId!,
        tier: meta.tier,
        vehicleId: meta.vehicleId,
        vehicleCategory: meta.vehicleCategory ?? meta.vehicleId,
        pickupStop: meta.pickupStop,
        dropStop: meta.dropStop,
        pickupAddress: meta.pickupAddress,
        dropAddress: meta.dropAddress,
        morningTime: meta.morningTime,
        eveningTime: meta.eveningTime,
        paymentMethodId: 'razorpay',
        paymentMethod: 'razorpay',
      });

      await prisma.$transaction([
        prisma.financialLedger.create({
          data: {
            id: generatePrefixedId('LED'),
            entryType: 'route_pass_gateway_payment',
            accountBucket: 'platform_revenue',
            direction: 'CREDIT',
            amountInr: amountDec.toFixed(2),
            referenceId: pass.id,
            idempotencyKey: ledgerKey,
            notes: `Razorpay Route Pass payment (${paymentDetails.paymentId})`,
          },
        }),
        prisma.gatewayPayment.update({
          where: { id: current.id },
          data: {
            status: 'captured',
            razorpayPaymentId: paymentDetails.paymentId,
            razorpaySignature: paymentDetails.signature ?? current.razorpaySignature,
            referenceId: pass.id,
            verifiedAt: now,
          },
        }),
      ]);

      return {
        verified: true,
        idempotent: false,
        status: 'captured',
        gatewayPaymentId: current.id,
        purpose: current.purpose,
        orderId: current.razorpayOrderId,
        paymentId: paymentDetails.paymentId,
        referenceId: pass.id,
        amountInr,
        pass,
        verifiedAtIso: now.toISOString(),
      };
    }

    // ride_payment
    await prisma.$transaction(async (tx) => {
      await tx.financialLedger.create({
        data: {
          id: generatePrefixedId('LED'),
          rideId: meta.rideId ?? null,
          entryType: 'ride_gateway_payment',
          accountBucket: 'customer_payment',
          direction: 'CREDIT',
          amountInr: amountDec.toFixed(2),
          referenceId: meta.rideId ?? paymentDetails.paymentId,
          idempotencyKey: ledgerKey,
          notes: `Razorpay ride payment (${paymentDetails.paymentId})`,
        },
      });

      await tx.notification.create({
        data: {
          id: generatePrefixedId('NTF'),
          userId: current.userId,
          roleScope: 'customer',
          kind: 'payment',
          rideId: meta.rideId ?? null,
          title: 'Ride Payment Confirmed',
          body: `₹${amountDec.toFixed(2)} paid securely via Razorpay (${paymentDetails.paymentId}).`,
        },
      });

      await tx.gatewayPayment.update({
        where: { id: current.id },
        data: {
          status: 'captured',
          razorpayPaymentId: paymentDetails.paymentId,
          razorpaySignature: paymentDetails.signature ?? current.razorpaySignature,
          referenceId: meta.rideId ?? paymentDetails.paymentId,
          verifiedAt: now,
        },
      });
    });

    void pushNotificationsService
      .sendPushToUser({
        userId: current.userId,
        roleScope: 'customer',
        kind: 'payment',
        title: 'Ride Payment Confirmed',
        body: `₹${amountDec.toFixed(2)} paid securely via Razorpay (${paymentDetails.paymentId}).`,
        data: { screen: meta.rideId ? 'RideAccepted' : 'Notifications', rideId: meta.rideId ?? null },
      })
      .catch(() => {});

    return {
      verified: true,
      idempotent: false,
      status: 'captured',
      gatewayPaymentId: current.id,
      purpose: current.purpose,
      orderId: current.razorpayOrderId,
      paymentId: paymentDetails.paymentId,
      referenceId: meta.rideId ?? paymentDetails.paymentId,
      amountInr,
      verifiedAtIso: now.toISOString(),
    };
  } catch (err) {
    // Release claim back to 'created' only if not captured yet so client can retry safely
    await prisma.gatewayPayment.updateMany({
      where: { id: current.id, status: 'authorized' },
      data: { status: 'created' },
    });
    throw err;
  }
}

export async function verifyAndFulfillCheckoutPayment(
  userId: string,
  input: {
    orderId: string;
    paymentId: string;
    signature: string;
  }
) {
  const prisma = getPrisma();
  const record = await prisma.gatewayPayment.findUnique({
    where: { razorpayOrderId: input.orderId },
  });
  if (!record) {
    throw new NotFoundError('Razorpay order record was not found.');
  }
  if (record.userId !== userId) {
    throw new ForbiddenError('You do not own this payment order.');
  }

  if (record.status === 'captured') {
    return buildIdempotentResult(record);
  }

  const validSig = verifyCheckoutSignature({
    orderId: input.orderId,
    paymentId: input.paymentId,
    signature: input.signature,
  });

  if (!validSig) {
    await prisma.gatewayPayment.updateMany({
      where: { id: record.id, status: { not: 'captured' } },
      data: { status: 'failed', razorpayPaymentId: input.paymentId },
    });
    throw new BadRequestError(
      'Invalid Razorpay checkout signature.',
      undefined,
      'INVALID_PAYMENT_SIGNATURE'
    );
  }

  let methodLabel: string | undefined;
  const rzpPayment = await fetchRazorpayPayment(input.paymentId);
  if (rzpPayment.order_id && rzpPayment.order_id !== input.orderId) {
    throw new BadRequestError('Payment does not match the expected Razorpay order.');
  }
  if (rzpPayment.status === 'failed' || rzpPayment.status === 'refunded') {
    await prisma.gatewayPayment.updateMany({
      where: { id: record.id, status: { not: 'captured' } },
      data: { status: 'failed', razorpayPaymentId: input.paymentId },
    });
    throw new BadRequestError(`Razorpay payment is ${rzpPayment.status}.`);
  }
  const expectedPaise = Math.round(d(record.amountInr).mul(100).toNumber());
  if (rzpPayment.amount < expectedPaise) {
    throw new BadRequestError('Paid amount is less than the order amount.');
  }
  methodLabel = rzpPayment.vpa || rzpPayment.method?.toUpperCase() || undefined;

  return fulfillGatewayPayment(record.id, {
    paymentId: input.paymentId,
    signature: input.signature,
    methodLabel,
  });
}

export async function verifyAndFulfillPaymentLink(userId: string, paymentLinkId: string) {
  const prisma = getPrisma();
  const record = await prisma.gatewayPayment.findFirst({
    where: { paymentLinkId, userId },
  });
  if (!record) {
    throw new NotFoundError('Payment link record not found.');
  }

  if (record.status === 'captured') {
    return buildIdempotentResult(record);
  }

  const link = await fetchRazorpayPaymentLink(paymentLinkId);
  if (link.status !== 'paid') {
    throw new BadRequestError(
      `Payment has not been completed yet (status: ${link.status}).`,
      { status: link.status },
      'PAYMENT_NOT_COMPLETED'
    );
  }

  const paidItem =
    link.payments?.find((p) => p.status === 'captured' || p.status === 'authorized') ??
    link.payments?.[0];

  const resolvedPaymentId = paidItem?.payment_id ?? `plink_${paymentLinkId}`;
  return fulfillGatewayPayment(record.id, {
    paymentId: resolvedPaymentId,
    signature: null,
    methodLabel: 'Razorpay Payment Link',
  });
}

export async function getGatewayPaymentStatus(userId: string, orderId: string) {
  const prisma = getPrisma();
  const record = await prisma.gatewayPayment.findUnique({
    where: { razorpayOrderId: orderId },
  });
  if (!record) {
    throw new NotFoundError('Payment order not found.');
  }
  if (record.userId !== userId) {
    throw new ForbiddenError('You do not have access to this payment record.');
  }
  return buildIdempotentResult(record);
}

export async function handleRazorpayWebhook(rawBody: Buffer, signature: string) {
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw new UnauthorizedError(
      'Invalid Razorpay webhook signature.',
      'INVALID_WEBHOOK_SIGNATURE'
    );
  }

  const eventPayload = JSON.parse(rawBody.toString('utf8')) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string | null;
          method?: string;
          vpa?: string;
          status?: string;
        };
      };
      payout?: {
        entity?: {
          id: string;
          status: string;
          utr?: string | null;
          failure_reason?: string | null;
          reference_id?: string | null;
        };
      };
    };
  };

  const event = eventPayload.event ?? 'unknown';
  const prisma = getPrisma();

  if (
    event === 'payment.captured' ||
    event === 'payment.authorized' ||
    event === 'order.paid'
  ) {
    const payEntity = eventPayload.payload?.payment?.entity;
    const orderId = payEntity?.order_id;
    if (orderId && payEntity?.id) {
      const record = await prisma.gatewayPayment.findUnique({
        where: { razorpayOrderId: orderId },
      });
      if (record && record.status !== 'captured') {
        await fulfillGatewayPayment(record.id, {
          paymentId: payEntity.id,
          signature: null,
          methodLabel: payEntity.vpa || payEntity.method?.toUpperCase() || 'Webhook',
        });
      }
    }
  } else if (event === 'payment.failed') {
    const payEntity = eventPayload.payload?.payment?.entity;
    const orderId = payEntity?.order_id;
    if (orderId) {
      await prisma.gatewayPayment.updateMany({
        where: { razorpayOrderId: orderId, status: { not: 'captured' } },
        data: {
          status: 'failed',
          ...(payEntity?.id ? { razorpayPaymentId: payEntity.id } : {}),
        },
      });
    }
  } else if (event.startsWith('payout.')) {
    const payoutEntity = eventPayload.payload?.payout?.entity;
    if (payoutEntity?.id) {
      await financeService.applyRazorpayXPayoutWebhook(event, payoutEntity);
    }
  }

  return { received: true, event };
}

export async function refundCapturedRidePayment(
  rideId: string,
  reason: string
): Promise<{ refunded: boolean; refundId?: string; amountInr?: number }> {
  const prisma = getPrisma();
  const captured = await prisma.gatewayPayment.findFirst({
    where: {
      referenceId: rideId,
      purpose: 'ride_payment',
      status: 'captured',
    },
  });
  if (!captured?.razorpayPaymentId || !isRazorpayConfigured()) {
    return { refunded: false };
  }

  const amountDec = d(captured.amountInr);
  const amountPaise = Math.round(amountDec.mul(100).toNumber());

  try {
    const refund = await createRazorpayRefund({
      paymentId: captured.razorpayPaymentId,
      amountPaise,
      notes: { rideId, reason },
    });

    await prisma.$transaction(async (tx) => {
      await tx.gatewayPayment.update({
        where: { id: captured.id },
        data: { status: 'refunded' },
      });

      const ledKey = `led:rzp_refund:${captured.id}`;
      const existingLed = await tx.financialLedger.findFirst({
        where: { idempotencyKey: ledKey },
      });
      if (!existingLed) {
        await tx.financialLedger.create({
          data: {
            id: generatePrefixedId('LED'),
            rideId,
            entryType: 'ride_gateway_refund',
            accountBucket: 'customer_payment',
            direction: 'DEBIT',
            amountInr: amountDec.toFixed(2),
            referenceId: refund.id,
            idempotencyKey: ledKey,
            notes: `Razorpay refund (${refund.id}) for cancelled ride: ${reason}`,
          },
        });
      }

      await tx.notification.create({
        data: {
          id: generatePrefixedId('NTF'),
          userId: captured.userId,
          roleScope: 'customer',
          kind: 'payment',
          rideId,
          title: 'Ride Payment Refunded',
          body: `₹${amountDec.toFixed(2)} refund initiated via Razorpay (${refund.id}) for your cancelled ride.`,
        },
      });
    });

    void pushNotificationsService
      .sendPushToUser({
        userId: captured.userId,
        roleScope: 'customer',
        kind: 'payment',
        title: 'Ride Payment Refunded',
        body: `₹${amountDec.toFixed(2)} refund initiated via Razorpay (${refund.id}) for your cancelled ride.`,
        data: { screen: 'WalletTab', rideId },
      })
      .catch(() => {});

    return {
      refunded: true,
      refundId: refund.id,
      amountInr: moneyNumber(amountDec),
    };
  } catch (err) {
    console.warn('[payments] Failed to refund Razorpay ride payment cleanly:', err);
    return { refunded: false };
  }
}
