import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const { sentEmails, mockCreateTestAccount, mockSendMail, mockGetTestMessageUrl } = vi.hoisted(
  () => {
    const captured: Array<{
      from: string;
      to: string;
      subject: string;
      text: string;
      html: string;
    }> = [];
    const sendMail = vi.fn(async (mail: (typeof captured)[number]) => {
      captured.push(mail);
      return { messageId: `<msg-${captured.length}@test>` };
    });
    const createTestAccount = vi.fn(async () => ({
      user: 'ethereal-user@ethereal.email',
      pass: 'ethereal-pass',
      smtp: { host: 'smtp.ethereal.email', port: 587, secure: false },
      imap: { host: 'imap.ethereal.email', port: 993, secure: true },
      pop3: { host: 'pop3.ethereal.email', port: 995, secure: true },
      web: 'https://ethereal.email',
    }));
    const getTestMessageUrl = vi.fn((info: { messageId?: string }) =>
      info?.messageId ? `https://ethereal.email/message/${info.messageId}` : false
    );
    return {
      sentEmails: captured,
      mockCreateTestAccount: createTestAccount,
      mockSendMail: sendMail,
      mockGetTestMessageUrl: getTestMessageUrl,
    };
  }
);

vi.mock('nodemailer', () => ({
  default: {
    createTestAccount: mockCreateTestAccount,
    createTransport: vi.fn(() => ({ sendMail: mockSendMail })),
    getTestMessageUrl: mockGetTestMessageUrl,
  },
}));

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';

let testDb: UnifiedTestDbHandle;
let app: ReturnType<typeof createApp>;

const ORIGINAL_ENV = {
  NODE_ENV: env.NODE_ENV,
  EMAIL_PROVIDER: env.EMAIL_PROVIDER,
  BREVO_API_KEY: env.BREVO_API_KEY,
  RESEND_API_KEY: env.RESEND_API_KEY,
  EMAIL_WEBHOOK_URL: env.EMAIL_WEBHOOK_URL,
  SMTP_HOST: env.SMTP_HOST,
  SMTP_PORT: env.SMTP_PORT,
  SMTP_SECURE: env.SMTP_SECURE,
  SMTP_USER: env.SMTP_USER,
  SMTP_PASSWORD: env.SMTP_PASSWORD,
  EMAIL_FROM: env.EMAIL_FROM,
};

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();
});

afterAll(async () => {
  Object.assign(env, ORIGINAL_ENV);
  await testDb?.close();
});

describe('Email OTP Delivery (Ethereal Test Sandbox & Production SMTP)', () => {
  it('auto-provisions cached Ethereal sandbox inbox in production, returns previewUrl without devOtpCode, and verifies OTP end-to-end', async () => {
    env.NODE_ENV = 'production';
    env.EMAIL_PROVIDER = 'ethereal';
    env.SMTP_HOST = '';
    env.SMTP_USER = '';
    env.SMTP_PASSWORD = '';
    env.EMAIL_FROM = '';

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Ethereal QA Rider',
      phone: '9876500991',
      email: 'ethereal.qa@example.com',
      password: 'password123',
      role: 'customer',
    });

    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    expect(reg.body.signupOtpRequired).toBe(true);
    expect(reg.body.verification.email.provider).toBe('ethereal');
    expect(reg.body.verification.email.delivered).toBe(true);
    expect(reg.body.verification.email.previewUrl).toMatch(
      /^https:\/\/ethereal\.email\/message\//
    );
    expect(reg.body.verification.email.devOtpCode).toBeUndefined();
    expect(mockCreateTestAccount).toHaveBeenCalledTimes(1);

    const lastMail = sentEmails[sentEmails.length - 1];
    expect(lastMail.to).toBe('ethereal.qa@example.com');
    expect(lastMail.html).toContain('Ultra Rapido Verification Code');
    const codeMatch = lastMail.text.match(/\b(\d{4})\b/);
    expect(codeMatch).toBeTruthy();

    const verifyRes = await request(app).post('/api/v1/auth/otp/verify').send({
      target: 'ethereal.qa@example.com',
      code: codeMatch![1],
      channel: 'email',
      purpose: 'signup',
    });
    expect(verifyRes.status, JSON.stringify(verifyRes.body)).toBe(200);
    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.accessToken).toBeTruthy();

    // Subsequent password reset reuses the same cached Ethereal account
    const resetRes = await request(app)
      .post('/api/v1/auth/password-reset/request')
      .send({ target: 'ethereal.qa@example.com' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.provider).toBe('ethereal');
    expect(resetRes.body.previewUrl).toMatch(/^https:\/\/ethereal\.email\/message\//);
    expect(mockCreateTestAccount).toHaveBeenCalledTimes(1);
  });

  it('uses production SMTP (Gmail/Brevo) without exposing previewUrl or devOtpCode', async () => {
    env.NODE_ENV = 'production';
    env.EMAIL_PROVIDER = 'smtp';
    env.SMTP_HOST = 'smtp.gmail.com';
    env.SMTP_PORT = 587;
    env.SMTP_SECURE = false;
    env.SMTP_USER = 'ops@ultrarapido.in';
    env.SMTP_PASSWORD = 'abcdabcdabcdabcd';
    env.EMAIL_FROM = 'Ultra Rapido <ops@ultrarapido.in>';

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Production Mail User',
      phone: '9876500992',
      email: 'prod.user@example.com',
      password: 'password123',
      role: 'customer',
    });

    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    expect(reg.body.verification.email.provider).toBe('smtp');
    expect(reg.body.verification.email.delivered).toBe(true);
    expect(reg.body.verification.email.previewUrl).toBeUndefined();
    expect(reg.body.verification.email.devOtpCode).toBeUndefined();
  });

  it('rejects unconfigured or incomplete SMTP settings cleanly in production', async () => {
    env.NODE_ENV = 'production';
    env.EMAIL_PROVIDER = 'auto';
    env.SMTP_HOST = '';
    env.SMTP_USER = '';
    env.SMTP_PASSWORD = '';
    env.EMAIL_FROM = '';

    const missingRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Unconfigured Mail User',
      phone: '9876500993',
      email: 'unconfigured@example.com',
      password: 'password123',
      role: 'customer',
    });
    expect(missingRes.status).toBe(503);
    expect(missingRes.body.error.code).toBe('EMAIL_PROVIDER_NOT_CONFIGURED');
  });

  it('delivers OTP emails over HTTPS port 443 via Brevo API and HTTPS webhook cleanly', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ messageId: 'ok' }), { status: 201 }));

    try {
      env.NODE_ENV = 'production';
      env.EMAIL_PROVIDER = 'auto';
      env.BREVO_API_KEY = 'xkeysib-test-123';
      env.EMAIL_FROM = 'Ultra Rapido <premk33276@gmail.com>';
      env.SMTP_HOST = '';
      env.EMAIL_WEBHOOK_URL = '';

      const brevoReg = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Brevo HTTPS Rider',
        phone: '9876500994',
        email: 'brevo.https@example.com',
        password: 'password123',
        role: 'customer',
      });
      expect(brevoReg.status, JSON.stringify(brevoReg.body)).toBe(201);
      expect(brevoReg.body.verification.email.provider).toBe('brevo');
      expect(brevoReg.body.verification.email.delivered).toBe(true);
      expect(brevoReg.body.verification.email.devOtpCode).toBeUndefined();
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://api.brevo.com/v3/smtp/email',
        expect.objectContaining({ method: 'POST' })
      );

      env.BREVO_API_KEY = '';
      env.EMAIL_WEBHOOK_URL = 'https://script.google.com/macros/s/demo/exec';
      const hookReg = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Webhook HTTPS Rider',
        phone: '9876500995',
        email: 'webhook.https@example.com',
        password: 'password123',
        role: 'customer',
      });
      expect(hookReg.status, JSON.stringify(hookReg.body)).toBe(201);
      expect(hookReg.body.verification.email.provider).toBe('webhook');
      expect(hookReg.body.verification.email.delivered).toBe(true);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
