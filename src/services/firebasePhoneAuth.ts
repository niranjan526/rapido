import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type ConfirmationResult,
} from 'firebase/auth';
import { Platform } from 'react-native';

import { getFirebaseAuth, isFirebaseConfigured } from '@/config/firebase';

const pendingConfirmations = new Map<string, ConfirmationResult>();
let activeVerifier: RecaptchaVerifier | null = null;

export function toE164Phone(rawPhone: string, defaultCountryCode = '+91'): string {
  const cleaned = rawPhone.trim().replace(/[\s-]/g, '');
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  const cc = defaultCountryCode.startsWith('+')
    ? defaultCountryCode
    : `+${defaultCountryCode.replace(/\D/g, '')}`;
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${cc}${digits}`;
  }
  return `+${digits}`;
}

export function isFirebasePhoneAuthWebAvailable(): boolean {
  return (
    Platform.OS === 'web' &&
    isFirebaseConfigured() &&
    typeof document !== 'undefined'
  );
}

function getOrCreateRecaptchaContainer(): HTMLElement {
  const id = 'firebase-recaptcha-container';
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.style.position = 'fixed';
    el.style.bottom = '0px';
    el.style.right = '0px';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
  }
  return el;
}

export function clearFirebaseRecaptcha(): void {
  if (activeVerifier) {
    try {
      activeVerifier.clear();
    } catch {
      // Ignore cleanup errors on unmounted container
    }
    activeVerifier = null;
  }
}

export async function sendFirebasePhoneOtp(
  phone: string,
  countryCode = '+91'
): Promise<{ sent: boolean; e164Phone: string; errorCode?: string; errorMessage?: string }> {
  const auth = getFirebaseAuth();
  const e164Phone = toE164Phone(phone, countryCode);

  if (!auth || !isFirebasePhoneAuthWebAvailable()) {
    return {
      sent: false,
      e164Phone,
      errorCode: 'FIREBASE_WEB_UNAVAILABLE',
      errorMessage: 'Firebase Web Phone Auth is not available on this platform.',
    };
  }

  try {
    clearFirebaseRecaptcha();
    const container = getOrCreateRecaptchaContainer();
    activeVerifier = new RecaptchaVerifier(auth, container, {
      size: 'invisible',
    });

    const confirmation = await signInWithPhoneNumber(auth, e164Phone, activeVerifier);
    pendingConfirmations.set(e164Phone, confirmation);
    return { sent: true, e164Phone };
  } catch (error: unknown) {
    clearFirebaseRecaptcha();
    const errCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : 'FIREBASE_SMS_FAILED';
    const errMessage =
      error instanceof Error ? error.message : 'Unable to send Firebase SMS OTP.';
    return {
      sent: false,
      e164Phone,
      errorCode: errCode,
      errorMessage: errMessage,
    };
  }
}

export function hasPendingFirebasePhoneConfirmation(
  phone: string,
  countryCode = '+91'
): boolean {
  const e164Phone = toE164Phone(phone, countryCode);
  return pendingConfirmations.has(e164Phone);
}

export async function confirmFirebasePhoneOtp(
  phone: string,
  code: string,
  countryCode = '+91'
): Promise<{ firebaseIdToken: string; e164Phone: string }> {
  const e164Phone = toE164Phone(phone, countryCode);
  const confirmation = pendingConfirmations.get(e164Phone);
  if (!confirmation) {
    throw new Error('Firebase OTP session expired. Tap Resend Code to request a new SMS OTP.');
  }

  const credential = await confirmation.confirm(code.trim());
  const firebaseIdToken = await credential.user.getIdToken();
  pendingConfirmations.delete(e164Phone);
  clearFirebaseRecaptcha();

  const auth = getFirebaseAuth();
  if (auth) {
    await signOut(auth).catch(() => undefined);
  }

  return { firebaseIdToken, e164Phone };
}
