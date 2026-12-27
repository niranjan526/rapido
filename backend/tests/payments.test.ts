import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';

let testDb: UnifiedTestDbHandle;
let app: ReturnType<typeof createApp>;

const ORIGINAL_ENV = {
  RAZORPAY_KEY_ID: env.RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: env.RAZORPAY_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: env.RAZORPAY_WEBHOOK_SECRET,
  RAZORPAYX_KEY_ID: env.RAZORPAYX_KEY_ID,
  RAZORPAYX_KEY_SECRET: env.RAZORPAYX_KEY_SECRET,
  RAZORPAYX_ACCOUNT_NUMBER: env.RAZORPAYX_ACCOUNT_NUMBER,
  RAZORPAYX_EFFECTIVE_KEY_ID: env.RAZORPAYX_EFFECTIVE_KEY_ID,
  RAZORPAYX_EFFECTIVE_KEY_SECRET: env.RAZORPAYX_EFFECTIVE_KEY_SECRET,
  HAS_RAZORPAY: env.HAS_RAZORPAY,
  HAS_RAZORPAYX: env.HAS_RAZORPAYX,
};

const TEST_KEY_ID = 'rzp_test_vitestkey123';
const TEST_KEY_SECRET = 'vitest_secret_key_456789';
const TEST_WEBHOOK_SECRET = 'vitest_webhook_secret_98765';
const TEST_X_ACC = '2323230041626905';

let orderSeq = 1;
let payoutSeq = 1;
let mockPayoutStatus = 'processing';
let mockPayoutUtr: string | null = null;
let failNextRazorpayXPayout = false;

function signCheckout(orderId: string, paymentId: string): string {
  return crypto
    .createHmac('sha256', TEST_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function signWebhook(body: string): string {
  return crypto
    .createHmac('sha256', TEST_WEBHOOK_SECRET)
    .update(Buffer.from(body, 'utf8'))
    .digest('hex');
}

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();

  env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
  env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  env.RAZORPAYX_KEY_ID = TEST_KEY_ID;
  env.RAZORPAYX_KEY_SECRET = TEST_KEY_SECRET;
  env.RAZORPAYX_EFFECTIVE_KEY_ID = TEST_KEY_ID;
  env.RAZORPAYX_EFFECTIVE_KEY_SECRET = TEST_KEY_SECRET;
  env.RAZORPAYX_ACCOUNT_NUMBER = TEST_X_ACC;
  env.HAS_RAZORPAY = true;
  env.HAS_RAZORPAYX = true;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const bodyObj = init?.body ? (JSON.parse(String(init.body)) as Record<string, any>) : {};

      if (url.endsWith('/orders') && init?.method === 'POST') {
        const orderId = `order_test_${orderSeq++}`;
        return new Response(
          JSON.stringify({
            id: orderId,
            entity: 'order',
            amount: bodyObj.amount,
            amount_paid: 0,
            amount_due: bodyObj.amount,
            currency: 'INR',
            receipt: bodyObj.receipt,
            status: 'created',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/refund') && init?.method === 'POST') {
        const paymentId = url.split('/payments/')[1].split('/')[0];
        return new Response(
          JSON.stringify({
            id: `rfnd_test_${orderSeq++}`,
            entity: 'refund',
            amount: bodyObj.amount ?? 7200,
            currency: 'INR',
            payment_id: paymentId,
            status: 'processed',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/payments/pay_')) {
        const paymentId = url.split('/payments/')[1].split('?')[0];
        return new Response(
          JSON.stringify({
            id: paymentId,
            entity: 'payment',
            amount: 100000,
            currency: 'INR',
            status: 'captured',
            order_id: null,
            method: 'upi',
            vpa: 'raju@okicici',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/contacts') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'cont_test_001',
            name: bodyObj.name ?? 'Captain',
            type: 'vendor',
            active: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/fund_accounts') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'fa_test_001',
            contact_id: bodyObj.contact_id ?? 'cont_test_001',
            account_type: bodyObj.account_type ?? 'vpa',
            active: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.endsWith('/payouts') && init?.method === 'POST') {
        if (failNextRazorpayXPayout) {
          failNextRazorpayXPayout = false;
          return new Response(
            JSON.stringify({ error: { description: 'Simulated RazorpayX payout error' } }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }
        const pid = `pout_test_${payoutSeq++}`;
        return new Response(
          JSON.stringify({
            id: pid,
            entity: 'payout',
            fund_account_id: bodyObj.fund_account_id,
            amount: bodyObj.amount,
            currency: 'INR',
            mode: bodyObj.mode ?? 'UPI',
            purpose: 'payout',
            status: mockPayoutStatus,
            utr: mockPayoutUtr,
            reference_id: bodyObj.reference_id,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/payouts/pout_')) {
        const pid = url.split('/payouts/')[1].split('?')[0];
        return new Response(
          JSON.stringify({
            id: pid,
            entity: 'payout',
            fund_account_id: 'fa_test_001',
            amount: 15000,
            currency: 'INR',
            mode: 'UPI',
            purpose: 'payout',
            status: mockPayoutStatus,
            utr: mockPayoutUtr,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ message: `Unmocked fetch ${url}` }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    })
  );
});

afterAll(async () => {
  vi.unstubAllGlobals();
  Object.assign(env, ORIGINAL_ENV);
  await testDb?.close();
});

describe('Razorpay Payments & RazorpayX Payouts Integration', () => {
  it('exposes public Razorpay config without leaking secrets', async () => {
    const res = await request(app).get('/api/v1/payments/config');
    expect(res.status).toBe(200);
    expect(res.body.provider).toBe('razorpay');
    expect(res.body.enabled).toBe(true);
    expect(res.body.keyId).toBe(TEST_KEY_ID);
    expect(res.body.payoutsEnabled).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(TEST_KEY_SECRET);
  });

  it('creates Razorpay order, validates HMAC signature, tops up wallet idempotently, and fulfills passes', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'raju@ultrarapido.in',
      password: 'rapido123',
      role: 'customer',
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.accessToken as string;

    const beforeWallet = await request(app)
      .get('/api/v1/wallet')
      .set('Authorization', `Bearer ${token}`);
    expect(beforeWallet.status).toBe(200);
    const initialBal = Number(beforeWallet.body.wallet.balanceInr);

    // 1. Create order for ₹250 wallet top-up
    const orderRes = await request(app)
      .post('/api/v1/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({
        purpose: 'wallet_topup',
        amountInr: 250,
        paymentMethod: 'UPI',
      });
    expect(orderRes.status, JSON.stringify(orderRes.body)).toBe(201);
    expect(orderRes.body.amountPaise).toBe(25000);
    const orderId = orderRes.body.orderId as string;

    // 2. Reject invalid HMAC signature
    const badVerify = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        orderId,
        paymentId: 'pay_test_bad',
        signature: 'deadbeef1234567890',
      });
    expect(badVerify.status).toBe(400);

    // 3. Verify valid HMAC signature -> wallet credited once
    const goodPaymentId = 'pay_test_topup_01';
    const sig = signCheckout(orderId, goodPaymentId);
    const verifyRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        orderId,
        paymentId: goodPaymentId,
        signature: sig,
      });
    expect(verifyRes.status, JSON.stringify(verifyRes.body)).toBe(200);
    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.balanceInr).toBeCloseTo(initialBal + 250, 2);

    // 4. Repeat verification -> idempotent, NO double credit
    const replayRes = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${token}`)
      .send({
        orderId,
        paymentId: goodPaymentId,
        signature: sig,
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.idempotent).toBe(true);
    expect(replayRes.body.balanceInr).toBeCloseTo(initialBal + 250, 2);

    // 5. Distance Pass purchase via Razorpay webhook signature verification
    const plansRes = await request(app)
      .get('/api/v1/passes/plans')
      .set('Authorization', `Bearer ${token}`);
    expect(plansRes.status).toBe(200);
    const distancePlan = (
      plansRes.body.plans as Array<{ id: string; passKind?: string }>
    )?.find((p) => p.passKind === 'distance_pass');
    expect(distancePlan?.id).toBeTruthy();

    const passOrderRes = await request(app)
      .post('/api/v1/payments/razorpay/order')
      .set('Authorization', `Bearer ${token}`)
      .send({
        purpose: 'distance_pass',
        planId: distancePlan.id,
        vehicleId: 'bike',
        paymentMethod: 'upi',
      });
    expect(passOrderRes.status).toBe(201);

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_test_pass_webhook_01',
            order_id: passOrderRes.body.orderId,
            method: 'upi',
            vpa: 'raju@okicici',
            status: 'captured',
          },
        },
      },
    });

    const badWebhook = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('x-razorpay-signature', 'invalid_sig')
      .set('Content-Type', 'application/json')
      .send(webhookBody);
    expect(badWebhook.status).toBe(401);

    const goodWebhook = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('x-razorpay-signature', signWebhook(webhookBody))
      .set('Content-Type', 'application/json')
      .send(webhookBody);
    expect(goodWebhook.status).toBe(200);
    expect(goodWebhook.body.received).toBe(true);

    const statusRes = await request(app)
      .get(`/api/v1/payments/status/${passOrderRes.body.orderId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe('captured');
    expect(statusRes.body.referenceId).toBeTruthy();
  });

  it('links Captain UPI account, executes RazorpayX payout, syncs settlement UTR, and refunds reversed payouts', async () => {
    const drvLogin = await request(app).post('/api/driver/auth/login').send({
      identifier: 'vikram@ultrarapido.in',
      password: 'rapido123',
      role: 'captain',
    });
    expect(drvLogin.status).toBe(200);
    const driverToken = drvLogin.body.accessToken as string;

    // Link UPI payout account (triggers RazorpayX contact + fund account creation)
    const linkRes = await request(app)
      .post('/api/driver/payout-accounts')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        accountType: 'upi',
        upiId: 'vikram@okicici',
        holderName: 'Vikram Singh',
        isPrimary: true,
      });
    expect(linkRes.status, JSON.stringify(linkRes.body)).toBe(201);
    expect(linkRes.body.gatewayFundAccountId).toBe('fa_test_001');

    const walletBeforeRes = await request(app)
      .get('/api/driver/wallet')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(walletBeforeRes.status).toBe(200);
    const startBal = Number(walletBeforeRes.body.balanceInr);
    expect(startBal).toBeGreaterThanOrEqual(300);

    // 1. Initiate RazorpayX payout (returns processing)
    mockPayoutStatus = 'processing';
    mockPayoutUtr = null;
    const payoutRes = await request(app)
      .post('/api/driver/payouts')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        amountInr: 150,
        destination: 'vikram@okicici',
        idempotencyKey: `rzpx-payout-1-${Date.now()}`,
      });
    expect(payoutRes.status, JSON.stringify(payoutRes.body)).toBe(201);
    expect(payoutRes.body.gatewayMode).toBe('razorpayx');
    expect(payoutRes.body.payout.status).toBe('processing');
    expect(payoutRes.body.payout.gatewayPayoutId).toMatch(/^pout_test_/);

    // 2. Sync status -> settled with UTR
    mockPayoutStatus = 'processed';
    mockPayoutUtr = 'UTR202612270001';
    const syncRes = await request(app)
      .post(`/api/driver/payouts/${payoutRes.body.payout.id}/sync`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.synced).toBe(true);
    expect(syncRes.body.payout.status).toBe('completed');
    expect(syncRes.body.payout.gatewayUtr).toBe('UTR202612270001');

    // 3. Reversed payout via webhook refunds Captain wallet balance atomically
    mockPayoutStatus = 'processing';
    mockPayoutUtr = null;
    const secondPayoutRes = await request(app)
      .post('/api/driver/payouts')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        amountInr: 100,
        destination: 'vikram@okicici',
        idempotencyKey: `rzpx-payout-2-${Date.now()}`,
      });
    expect(secondPayoutRes.status).toBe(201);
    const secondPayoutId = secondPayoutRes.body.payout.id as string;
    const secondGatewayId = secondPayoutRes.body.payout.gatewayPayoutId as string;

    const revWebhookBody = JSON.stringify({
      event: 'payout.reversed',
      payload: {
        payout: {
          entity: {
            id: secondGatewayId,
            status: 'reversed',
            failure_reason: 'Beneficiary bank timeout',
            reference_id: secondPayoutId,
          },
        },
      },
    });
    const revHookRes = await request(app)
      .post('/api/v1/payments/razorpay/webhook')
      .set('x-razorpay-signature', signWebhook(revWebhookBody))
      .set('Content-Type', 'application/json')
      .send(revWebhookBody);
    expect(revHookRes.status).toBe(200);

    const walletAfterRes = await request(app)
      .get('/api/driver/wallet')
      .set('Authorization', `Bearer ${driverToken}`);
    // 150 succeeded, 100 was reversed & refunded => startBal - 150
    expect(Number(walletAfterRes.body.balanceInr)).toBeCloseTo(startBal - 150, 2);

    // 4. Failed immediate RazorpayX payout call rolls back wallet deduction immediately
    failNextRazorpayXPayout = true;
    const failedCallRes = await request(app)
      .post('/api/driver/payouts')
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        amountInr: 100,
        destination: 'vikram@okicici',
        idempotencyKey: `rzpx-payout-3-${Date.now()}`,
      });
    expect(failedCallRes.status).toBe(400);

    const walletAfterRollback = await request(app)
      .get('/api/driver/wallet')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(Number(walletAfterRollback.body.balanceInr)).toBeCloseTo(startBal - 150, 2);
  });

  it('resolves card ride bookings accurately, enforces wallet balance guard, and refunds pre-paid Razorpay rides on cancel', async () => {
    // Register a fresh customer with ₹0 wallet balance
    const freshPhone = '9876500112';
    const regRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Wallet Guard Rider',
      phone: freshPhone,
      password: 'password123',
      role: 'customer',
    });
    expect(regRes.status).toBe(201);
    const freshToken = regRes.body.accessToken as string;

    // 1. Booking with pm-wallet on ₹0 balance must fail with 400 INSUFFICIENT_WALLET_BALANCE
    const lowWalletRes = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({
        pickupAddress: 'Madhapur',
        dropAddress: 'Hitech City',
        pickupLat: 17.4486,
        pickupLng: 78.3908,
        dropLat: 17.439,
        dropLng: 78.374,
        vehicleId: 'bike',
        paymentMethodId: 'pm-wallet',
        quotedFareInr: 72,
      });
    expect(lowWalletRes.status).toBe(400);
    expect(lowWalletRes.body.error.code).toBe('INSUFFICIENT_WALLET_BALANCE');

    // 2. Booking with pm-card + verified pre-paid Razorpay ride payment resolves paymentMethodType === 'card'
    const rideOrderRes = await request(app)
      .post('/api/v1/payments/razorpay/order')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({
        purpose: 'ride_payment',
        amountInr: 72,
        paymentMethod: 'HDFC Bank Debit',
      });
    expect(rideOrderRes.status).toBe(201);

    const cardPayId = 'pay_test_ride_card_01';
    const verifyRidePay = await request(app)
      .post('/api/v1/payments/razorpay/verify')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({
        orderId: rideOrderRes.body.orderId,
        paymentId: cardPayId,
        signature: signCheckout(rideOrderRes.body.orderId, cardPayId),
      });
    expect(verifyRidePay.status).toBe(200);
    const gatewayPaymentId = verifyRidePay.body.gatewayPaymentId as string;

    const cardBookRes = await request(app)
      .post('/api/v1/rides/book')
      .set('Authorization', `Bearer ${freshToken}`)
      .send({
        pickupAddress: 'Madhapur',
        dropAddress: 'Hitech City',
        pickupLat: 17.4486,
        pickupLng: 78.3908,
        dropLat: 17.439,
        dropLng: 78.374,
        vehicleId: 'bike',
        paymentMethodId: 'pm-card',
        gatewayPaymentId,
        quotedFareInr: 72,
      });
    expect(cardBookRes.status, JSON.stringify(cardBookRes.body)).toBe(201);
    expect(cardBookRes.body.ride.paymentMethodType).toBe('card');

    // 3. Cancelling pre-paid ride triggers Razorpay refund and updates GatewayPayment status to 'refunded'
    const cancelRes = await request(app)
      .post(`/api/v1/rides/${cardBookRes.body.id}/cancel`)
      .set('Authorization', `Bearer ${freshToken}`)
      .send({ reason: 'Testing Razorpay refund on cancel' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.cancelled).toBe(true);
    expect(cancelRes.body.gatewayRefund.refunded).toBe(true);
    expect(cancelRes.body.gatewayRefund.refundId).toMatch(/^rfnd_test_/);

    const refundedStatus = await request(app)
      .get(`/api/v1/payments/status/${rideOrderRes.body.orderId}`)
      .set('Authorization', `Bearer ${freshToken}`);
    expect(refundedStatus.status).toBe(200);
    expect(refundedStatus.body.status).toBe('refunded');
  });
});
