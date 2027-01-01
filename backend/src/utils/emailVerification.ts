import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export interface EmailOtpDeliveryResult {
  sent: boolean;
  provider: 'brevo' | 'resend' | 'webhook' | 'smtp' | 'ethereal' | 'dev-local';
  previewUrl?: string;
}

let cachedEtherealAccountPromise: Promise<
  Awaited<ReturnType<typeof nodemailer.createTestAccount>>
> | null = null;

function isEtherealRequested(): boolean {
  return (
    env.EMAIL_PROVIDER === 'ethereal' ||
    env.SMTP_HOST.trim().toLowerCase() === 'ethereal'
  );
}

function isCustomEtherealSmtp(): boolean {
  return env.SMTP_HOST.trim().toLowerCase().includes('ethereal.email');
}

function hasSmtpSettings(): boolean {
  return Boolean(env.SMTP_HOST || env.SMTP_USER || env.SMTP_PASSWORD || env.EMAIL_FROM);
}

function isSmtpConfigured(): boolean {
  const credentialsPartial = Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD);
  if (
    credentialsPartial ||
    (env.EMAIL_PROVIDER === 'smtp' && (!env.SMTP_HOST || !env.EMAIL_FROM)) ||
    (hasSmtpSettings() && !isEtherealRequested() && (!env.SMTP_HOST || !env.EMAIL_FROM))
  ) {
    throw new AppError(
      503,
      'EMAIL_PROVIDER_MISCONFIGURED',
      'Email OTP delivery settings are incomplete. Configure SMTP_HOST, EMAIL_FROM, and both SMTP_USER/SMTP_PASSWORD or neither.'
    );
  }
  return Boolean(env.SMTP_HOST && env.EMAIL_FROM);
}

function parseSenderIdentity(rawFrom: string, fallbackEmail: string): {
  name: string;
  email: string;
} {
  const source = rawFrom.trim() || fallbackEmail.trim();
  const angleMatch = source.match(/^(.*)<([^>]+)>$/);
  if (angleMatch) {
    return {
      name: angleMatch[1].trim().replace(/^"|"$/g, '') || 'Ultra Rapido',
      email: angleMatch[2].trim(),
    };
  }
  return { name: 'Ultra Rapido', email: source };
}

async function getOrCreateEtherealAccount() {
  if (!cachedEtherealAccountPromise) {
    cachedEtherealAccountPromise = nodemailer.createTestAccount().catch((err) => {
      cachedEtherealAccountPromise = null;
      throw err;
    });
  }
  return cachedEtherealAccountPromise;
}

function buildOtpEmailContent(code: string) {
  const text = `Your Ultra Rapido verification code is ${code}. It expires in ${env.OTP_EXPIRY_MINUTES} minutes. Never share this code with anyone.`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#111827;">Ultra Rapido Verification Code</h2>
      <p style="margin:0 0 16px;color:#4b5563;font-size:14px;">Use the verification code below to verify your email address:</p>
      <div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:8px;padding:14px 20px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#111827;">
        ${code}
      </div>
      <p style="margin:16px 0 0;color:#6b7280;font-size:12px;">This code expires in ${env.OTP_EXPIRY_MINUTES} minutes. If you did not request this, you can safely ignore this email.</p>
    </div>
  `.trim();
  return { text, html };
}

async function sendViaBrevoHttps(
  target: string,
  subject: string,
  text: string,
  html: string
): Promise<EmailOtpDeliveryResult> {
  if (!env.BREVO_API_KEY) {
    throw new AppError(
      503,
      'EMAIL_PROVIDER_MISCONFIGURED',
      'BREVO_API_KEY is required when EMAIL_PROVIDER=brevo.'
    );
  }
  const sender = parseSenderIdentity(
    env.EMAIL_FROM,
    env.SMTP_USER || 'no-reply@ultrarapido.in'
  );
  if (!sender.email) {
    throw new AppError(
      503,
      'EMAIL_PROVIDER_MISCONFIGURED',
      'EMAIL_FROM or SMTP_USER must be set for Brevo email delivery.'
    );
  }

  let response: Response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'api-key': env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender,
        to: [{ email: target }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new AppError(
      503,
      'EMAIL_DELIVERY_FAILED',
      'Unable to reach Brevo HTTPS API. Please try again shortly.'
    );
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string };
    throw new AppError(
      503,
      'EMAIL_DELIVERY_FAILED',
      errBody.message || `Brevo email API failed (${response.status}).`
    );
  }

  return { sent: true, provider: 'brevo' };
}

async function sendViaResendHttps(
  target: string,
  subject: string,
  text: string,
  html: string
): Promise<EmailOtpDeliveryResult> {
  if (!env.RESEND_API_KEY) {
    throw new AppError(
      503,
      'EMAIL_PROVIDER_MISCONFIGURED',
      'RESEND_API_KEY is required when EMAIL_PROVIDER=resend.'
    );
  }
  const from = env.EMAIL_FROM || 'Ultra Rapido <onboarding@resend.dev>';

  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [target],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new AppError(
      503,
      'EMAIL_DELIVERY_FAILED',
      'Unable to reach Resend HTTPS API. Please try again shortly.'
    );
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string };
    throw new AppError(
      503,
      'EMAIL_DELIVERY_FAILED',
      errBody.message || `Resend email API failed (${response.status}).`
    );
  }

  return { sent: true, provider: 'resend' };
}

async function sendViaHttpsWebhook(
  target: string,
  subject: string,
  text: string,
  html: string,
  code: string
): Promise<EmailOtpDeliveryResult> {
  if (!env.EMAIL_WEBHOOK_URL) {
    throw new AppError(
      503,
      'EMAIL_PROVIDER_MISCONFIGURED',
      'EMAIL_WEBHOOK_URL is required when EMAIL_PROVIDER=webhook.'
    );
  }

  let response: Response;
  try {
    response = await fetch(env.EMAIL_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: target,
        from: env.EMAIL_FROM || env.SMTP_USER || 'Ultra Rapido',
        subject,
        text,
        html,
        code,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new AppError(
      503,
      'EMAIL_DELIVERY_FAILED',
      'Unable to reach HTTPS email webhook relay. Please try again shortly.'
    );
  }

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string };
    throw new AppError(
      503,
      'EMAIL_DELIVERY_FAILED',
      errBody.message || `HTTPS email webhook returned ${response.status}.`
    );
  }

  return { sent: true, provider: 'webhook' };
}

async function deliverEmail(
  target: string,
  subject: string,
  text: string,
  html: string,
  code = '',
  options?: { allowUnconfiguredInProd?: boolean }
): Promise<EmailOtpDeliveryResult> {

  if (env.EMAIL_PROVIDER === 'brevo' || (env.EMAIL_PROVIDER === 'auto' && env.BREVO_API_KEY)) {
    return sendViaBrevoHttps(target, subject, text, html);
  }

  if (env.EMAIL_PROVIDER === 'resend' || (env.EMAIL_PROVIDER === 'auto' && env.RESEND_API_KEY)) {
    return sendViaResendHttps(target, subject, text, html);
  }

  if (
    env.EMAIL_PROVIDER === 'webhook' ||
    (env.EMAIL_PROVIDER === 'auto' && env.EMAIL_WEBHOOK_URL)
  ) {
    return sendViaHttpsWebhook(target, subject, text, html, code);
  }

  if (isEtherealRequested()) {
    try {
      const testAccount = await getOrCreateEtherealAccount();
      const transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      const info = await transporter.sendMail({
        from: env.EMAIL_FROM || `Ultra Rapido <${testAccount.user}>`,
        to: target,
        subject,
        text,
        html,
      });
      const previewUrl = nodemailer.getTestMessageUrl(info) || undefined;
      if (previewUrl) {
        console.info(`[emailVerification] Ethereal test inbox preview: ${previewUrl}`);
      }
      return {
        sent: true,
        provider: 'ethereal',
        ...(previewUrl ? { previewUrl } : {}),
      };
    } catch {
      throw new AppError(
        503,
        'EMAIL_DELIVERY_FAILED',
        'Unable to send test OTP email via Ethereal SMTP (note Render Free Tier blocks ports 465/587; use BREVO_API_KEY or EMAIL_WEBHOOK_URL on Render Free Tier).'
      );
    }
  }

  if (!isSmtpConfigured()) {
    if (env.NODE_ENV === 'production' && !options?.allowUnconfiguredInProd) {
      throw new AppError(
        503,
        'EMAIL_PROVIDER_NOT_CONFIGURED',
        'Email OTP delivery is not configured. Configure BREVO_API_KEY, RESEND_API_KEY, EMAIL_WEBHOOK_URL, or SMTP settings before using email OTP.'
      );
    }
    return { sent: false, provider: 'dev-local' };
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    ...(env.SMTP_USER && env.SMTP_PASSWORD
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
      : {}),
  });

  try {
    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: target,
      subject,
      text,
      html,
    });
    const etherealCustom = isCustomEtherealSmtp();
    const previewUrl = etherealCustom
      ? nodemailer.getTestMessageUrl(info) || undefined
      : undefined;
    if (previewUrl) {
      console.info(`[emailVerification] Ethereal test inbox preview: ${previewUrl}`);
    }
    return {
      sent: true,
      provider: etherealCustom ? 'ethereal' : 'smtp',
      ...(previewUrl ? { previewUrl } : {}),
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : '';
    const hint = /timeout|ETIMEDOUT/i.test(errMsg)
      ? 'SMTP connection timed out (Render Free Tier blocks ports 25/465/587 — configure BREVO_API_KEY or EMAIL_WEBHOOK_URL over HTTPS instead).'
      : 'Unable to send the email verification code. Please check email settings or try again later.';
    throw new AppError(503, 'EMAIL_DELIVERY_FAILED', hint);
  }
}

export async function sendEmailOtp(
  target: string,
  code: string
): Promise<EmailOtpDeliveryResult> {
  const subject = 'Your Ultra Rapido verification code';
  const { text, html } = buildOtpEmailContent(code);
  return deliverEmail(target, subject, text, html, code);
}

export async function sendAdminNotificationEmail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailOtpDeliveryResult> {
  return deliverEmail(input.to, input.subject, input.text, input.html, '', {
    allowUnconfiguredInProd: true,
  });
}
