import { AppState, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import {
  razorpayPaymentService,
  type CreateRazorpayOrderPayload,
  type RazorpayOrderResult,
  type RazorpayVerifyResult,
} from '@/services/backendContract';

interface RazorpayWebSuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id?: string;
  razorpay_signature: string;
}

interface RazorpayWebOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpayWebSuccessResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayWebInstance {
  open: () => void;
  on?: (event: string, cb: (err: { error?: { description?: string } }) => void) => void;
}

interface RazorpayWindow {
  Razorpay?: new (options: RazorpayWebOptions) => RazorpayWebInstance;
}

let checkoutScriptPromise: Promise<void> | null = null;

function loadRazorpayWebScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Razorpay web checkout requires a browser environment.'));
  }

  const rzpWindow = window as unknown as RazorpayWindow;
  if (rzpWindow.Razorpay) {
    return Promise.resolve();
  }

  if (checkoutScriptPromise) {
    return checkoutScriptPromise;
  }

  checkoutScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          checkoutScriptPromise = null;
          reject(new Error('Failed to load Razorpay Checkout script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      checkoutScriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout. Check internet connectivity.'));
    };
    document.body.appendChild(script);
  });

  return checkoutScriptPromise;
}

export interface RazorpayCheckoutOutcome {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  order?: RazorpayOrderResult;
  verification?: RazorpayVerifyResult;
}

async function openWebCheckout(
  order: RazorpayOrderResult
): Promise<RazorpayCheckoutOutcome> {
  await loadRazorpayWebScript();
  const rzpWindow = window as unknown as RazorpayWindow;
  if (!rzpWindow.Razorpay) {
    return { ok: false, error: 'Razorpay Checkout SDK did not initialize cleanly.' };
  }

  return new Promise<RazorpayCheckoutOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: RazorpayCheckoutOutcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    const instance = new rzpWindow.Razorpay!({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'Ultra Rapido',
      description: order.description || 'Ultra Rapido Payment',
      order_id: order.orderId,
      prefill: order.prefill,
      theme: { color: '#FACC15' },
      handler: (response) => {
        void (async () => {
          try {
            const verification = await razorpayPaymentService.verifyPayment({
              orderId: response.razorpay_order_id || order.orderId,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            finish({ ok: true, order, verification });
          } catch (err) {
            finish({
              ok: false,
              order,
              error:
                err instanceof Error
                  ? err.message
                  : 'Razorpay payment verification failed.',
            });
          }
        })();
      },
      modal: {
        ondismiss: () => {
          finish({
            ok: false,
            cancelled: true,
            order,
            error: 'Payment checkout was cancelled.',
          });
        },
      },
    });

    instance.on?.('payment.failed', (failure) => {
      finish({
        ok: false,
        order,
        error:
          failure?.error?.description || 'Razorpay payment failed. Please try again.',
      });
    });

    instance.open();
  });
}

async function openNativePaymentLinkCheckout(
  order: RazorpayOrderResult
): Promise<RazorpayCheckoutOutcome> {
  if (!order.paymentLinkUrl || !order.paymentLinkId) {
    return {
      ok: false,
      order,
      error: 'Razorpay Payment Link URL was not returned by server.',
    };
  }

  let waitForForeground: Promise<void> | null = null;
  if (Platform.OS === 'android') {
    let sawBackground = false;
    waitForForeground = new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        sub.remove();
        resolve();
      }, 180000);
      const sub = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'background' || nextState === 'inactive') {
          sawBackground = true;
        } else if (nextState === 'active' && sawBackground) {
          clearTimeout(timeout);
          sub.remove();
          resolve();
        }
      });
    });
  }

  const browserRes = await WebBrowser.openBrowserAsync(order.paymentLinkUrl, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
  });

  if (Platform.OS === 'android' && browserRes.type === 'opened' && waitForForeground) {
    await waitForForeground;
  }

  // Verify the Payment Link on return (retry once after brief settlement delay)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const verification = await razorpayPaymentService.verifyPaymentLink(
        order.paymentLinkId
      );
      return { ok: true, order, verification };
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }

  return {
    ok: false,
    cancelled: true,
    order,
    error: 'Payment was not completed. Finish checkout in Razorpay or try again.',
  };
}

export async function startRazorpayCheckout(
  payload: Omit<CreateRazorpayOrderPayload, 'createPaymentLink'>
): Promise<RazorpayCheckoutOutcome> {
  try {
    const isNative = Platform.OS !== 'web';
    const order = await razorpayPaymentService.createOrder({
      ...payload,
      createPaymentLink: isNative,
    });

    if (Platform.OS === 'web') {
      return await openWebCheckout(order);
    }
    return await openNativePaymentLinkCheckout(order);
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : 'Unable to initiate Razorpay checkout.',
    };
  }
}
