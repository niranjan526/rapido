import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { BadRequestError } from '../../utils/errors.js';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export interface RazorpayOrderResponse {
  id: string;
  entity: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string | null;
  status: string;
  notes?: Record<string, string>;
}

export interface RazorpayPaymentResponse {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  status: string;
  order_id: string | null;
  method?: string;
  captured?: boolean;
  email?: string;
  contact?: string;
  vpa?: string;
}

export interface RazorpayRefundResponse {
  id: string;
  entity: string;
  amount: number;
  currency: string;
  payment_id: string;
  status: string;
}

export interface RazorpayPaymentLinkResponse {
  id: string;
  short_url: string;
  status: string;
  amount: number;
  currency: string;
  order_id?: string | null;
  payments?: Array<{
    payment_id: string;
    status: string;
    amount: number;
  }> | null;
}

export interface RazorpayXContactResponse {
  id: string;
  name: string;
  contact?: string;
  email?: string;
  type?: string;
  active?: boolean;
}

export interface RazorpayXFundAccountResponse {
  id: string;
  contact_id: string;
  account_type: 'vpa' | 'bank_account';
  active?: boolean;
}

export interface RazorpayXPayoutResponse {
  id: string;
  entity: string;
  fund_account_id: string;
  amount: number;
  currency: string;
  mode: string;
  purpose: string;
  status: 'queued' | 'pending' | 'processing' | 'processed' | 'reversed' | 'cancelled' | 'rejected';
  utr?: string | null;
  failure_reason?: string | null;
  reference_id?: string | null;
}

function buildBasicAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
}

async function razorpayFetch<T>(
  path: string,
  options: {
    method: 'GET' | 'POST';
    body?: Record<string, unknown>;
    extraHeaders?: Record<string, string>;
    useXCredentials?: boolean;
  }
): Promise<T> {
  const keyId = options.useXCredentials
    ? env.RAZORPAYX_EFFECTIVE_KEY_ID
    : env.RAZORPAY_KEY_ID;
  const keySecret = options.useXCredentials
    ? env.RAZORPAYX_EFFECTIVE_KEY_SECRET
    : env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new BadRequestError(
      'Razorpay API credentials are not configured on the server.',
      undefined,
      'PAYMENT_GATEWAY_NOT_CONFIGURED'
    );
  }

  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method: options.method,
    headers: {
      Authorization: buildBasicAuthHeader(keyId, keySecret),
      'Content-Type': 'application/json',
      ...(options.extraHeaders ?? {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: { description?: string; code?: string; reason?: string };
    message?: string;
  };

  if (!res.ok) {
    const desc =
      data.error?.description ||
      data.message ||
      `Razorpay request failed (${res.status})`;
    throw new BadRequestError(desc, { razorpayStatus: res.status }, 'RAZORPAY_API_ERROR');
  }

  return data as T;
}

export function isRazorpayConfigured(): boolean {
  return env.HAS_RAZORPAY;
}

export function isRazorpayXConfigured(): boolean {
  return env.HAS_RAZORPAYX;
}

export function verifyCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!env.RAZORPAY_KEY_SECRET) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(params.signature.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  return razorpayFetch<RazorpayOrderResponse>('/orders', {
    method: 'POST',
    body: {
      amount: params.amountPaise,
      currency: params.currency ?? 'INR',
      receipt: params.receipt,
      ...(params.notes ? { notes: params.notes } : {}),
    },
  });
}

export async function fetchRazorpayPayment(
  paymentId: string
): Promise<RazorpayPaymentResponse> {
  return razorpayFetch<RazorpayPaymentResponse>(
    `/payments/${encodeURIComponent(paymentId)}`,
    { method: 'GET' }
  );
}

export async function createRazorpayRefund(params: {
  paymentId: string;
  amountPaise?: number;
  notes?: Record<string, string>;
}): Promise<RazorpayRefundResponse> {
  return razorpayFetch<RazorpayRefundResponse>(
    `/payments/${encodeURIComponent(params.paymentId)}/refund`,
    {
      method: 'POST',
      body: {
        ...(typeof params.amountPaise === 'number' && params.amountPaise > 0
          ? { amount: params.amountPaise }
          : {}),
        ...(params.notes ? { notes: params.notes } : {}),
      },
    }
  );
}

export async function createRazorpayPaymentLink(params: {
  amountPaise: number;
  description: string;
  referenceId: string;
  callbackUrl?: string;
  customer?: { name?: string; email?: string | null; contact?: string | null };
}): Promise<RazorpayPaymentLinkResponse> {
  return razorpayFetch<RazorpayPaymentLinkResponse>('/payment_links', {
    method: 'POST',
    body: {
      amount: params.amountPaise,
      currency: 'INR',
      description: params.description,
      reference_id: params.referenceId,
      ...(params.customer
        ? {
            customer: {
              ...(params.customer.name ? { name: params.customer.name } : {}),
              ...(params.customer.email ? { email: params.customer.email } : {}),
              ...(params.customer.contact ? { contact: params.customer.contact } : {}),
            },
          }
        : {}),
      ...(params.callbackUrl ? { callback_url: params.callbackUrl, callback_method: 'get' } : {}),
      notes: {
        reference_id: params.referenceId,
      },
    },
  });
}

export async function fetchRazorpayPaymentLink(
  paymentLinkId: string
): Promise<RazorpayPaymentLinkResponse> {
  return razorpayFetch<RazorpayPaymentLinkResponse>(
    `/payment_links/${encodeURIComponent(paymentLinkId)}`,
    { method: 'GET' }
  );
}

export async function createRazorpayXContact(params: {
  name: string;
  email?: string | null;
  contact?: string | null;
  referenceId: string;
}): Promise<RazorpayXContactResponse> {
  return razorpayFetch<RazorpayXContactResponse>('/contacts', {
    method: 'POST',
    useXCredentials: true,
    body: {
      name: params.name,
      type: 'vendor',
      reference_id: params.referenceId,
      ...(params.email ? { email: params.email } : {}),
      ...(params.contact ? { contact: params.contact } : {}),
    },
  });
}

export async function createRazorpayXFundAccount(params: {
  contactId: string;
  accountType: 'bank' | 'upi';
  holderName: string;
  upiId?: string | null;
  accountNumber?: string | null;
  ifscCode?: string | null;
}): Promise<RazorpayXFundAccountResponse> {
  if (params.accountType === 'upi') {
    if (!params.upiId) {
      throw new BadRequestError('UPI ID is required for UPI payout fund account.');
    }
    return razorpayFetch<RazorpayXFundAccountResponse>('/fund_accounts', {
      method: 'POST',
      useXCredentials: true,
      body: {
        contact_id: params.contactId,
        account_type: 'vpa',
        vpa: { address: params.upiId },
      },
    });
  }

  if (!params.accountNumber || !params.ifscCode) {
    throw new BadRequestError('Bank account number and IFSC code are required.');
  }

  return razorpayFetch<RazorpayXFundAccountResponse>('/fund_accounts', {
    method: 'POST',
    useXCredentials: true,
    body: {
      contact_id: params.contactId,
      account_type: 'bank_account',
      bank_account: {
        name: params.holderName,
        ifsc: params.ifscCode,
        account_number: params.accountNumber,
      },
    },
  });
}

export async function createRazorpayXPayout(params: {
  fundAccountId: string;
  amountPaise: number;
  mode: 'UPI' | 'IMPS' | 'NEFT' | 'RTGS';
  referenceId: string;
  narration: string;
  idempotencyKey: string;
}): Promise<RazorpayXPayoutResponse> {
  return razorpayFetch<RazorpayXPayoutResponse>('/payouts', {
    method: 'POST',
    useXCredentials: true,
    extraHeaders: {
      'X-Payout-Idempotency': params.idempotencyKey,
    },
    body: {
      account_number: env.RAZORPAYX_ACCOUNT_NUMBER,
      fund_account_id: params.fundAccountId,
      amount: params.amountPaise,
      currency: 'INR',
      mode: params.mode,
      purpose: 'payout',
      queue_if_low_balance: true,
      reference_id: params.referenceId,
      narration: params.narration.slice(0, 30),
    },
  });
}

export async function fetchRazorpayXPayout(
  payoutId: string
): Promise<RazorpayXPayoutResponse> {
  return razorpayFetch<RazorpayXPayoutResponse>(
    `/payouts/${encodeURIComponent(payoutId)}`,
    { method: 'GET', useXCredentials: true }
  );
}
