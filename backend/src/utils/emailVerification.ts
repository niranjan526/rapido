import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

function hasSmtpSettings(): boolean {
  return Boolean(env.SMTP_HOST || env.SMTP_USER || env.SMTP_PASSWORD || env.EMAIL_FROM);
}

function isSmtpConfigured(): boolean {
  const credentialsConfigured = Boolean(env.SMTP_USER && env.SMTP_PASSWORD);
  const credentialsPartial = Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD);
  if (credentialsPartial || (hasSmtpSettings() && (!env.SMTP_HOST || !env.EMAIL_FROM))) {
    throw new AppError(
      503,
      'EMAIL_PROVIDER_MISCONFIGURED',
      'Email OTP delivery settings are incomplete. Configure SMTP_HOST, EMAIL_FROM, and both SMTP_USER/SMTP_PASSWORD or neither.'
    );
  }
  return Boolean(env.SMTP_HOST && env.EMAIL_FROM);
}

export async function sendEmailOtp(target: string, code: string): Promise<boolean> {
  if (!isSmtpConfigured()) {
    if (env.NODE_ENV === 'production') {
      throw new AppError(
        503,
        'EMAIL_PROVIDER_NOT_CONFIGURED',
        'Email OTP delivery is not configured. Configure SMTP settings before using email login.'
      );
    }
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    ...(env.SMTP_USER && env.SMTP_PASSWORD
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
      : {}),
  });

  try {
    await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: target,
      subject: 'Your Ultra Rapido verification code',
      text: `Your Ultra Rapido verification code is ${code}. It expires in ${env.OTP_EXPIRY_MINUTES} minutes.`,
    });
    return true;
  } catch {
    throw new AppError(
      503,
      'EMAIL_DELIVERY_FAILED',
      'Unable to send the email verification code. Please try again later.'
    );
  }
}
