import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import {
  resolveActiveStorageProviderName,
  storageService,
} from '../src/config/storage.js';
import { getPrisma } from '../src/db/prisma.js';
import { signAccessToken } from '../src/middlewares/auth.js';
import { createUnifiedTestDb, type UnifiedTestDbHandle } from './setupPrismaTestDb.js';

let testDb: UnifiedTestDbHandle;
let app: ReturnType<typeof createApp>;

const ORIGINAL_STORAGE_ENV = {
  STORAGE_PROVIDER: env.STORAGE_PROVIDER,
  STORAGE_PUBLIC_BASE_URL: env.STORAGE_PUBLIC_BASE_URL,
  SUPABASE_URL: env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_STORAGE_BUCKET: env.SUPABASE_STORAGE_BUCKET,
  SUPABASE_STORAGE_PUBLIC: env.SUPABASE_STORAGE_PUBLIC,
  CLOUDINARY_CLOUD_NAME: env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: env.CLOUDINARY_API_SECRET,
  CLOUDINARY_FOLDER: env.CLOUDINARY_FOLDER,
  S3_BUCKET: env.S3_BUCKET,
  S3_REGION: env.S3_REGION,
  S3_ENDPOINT: env.S3_ENDPOINT,
  S3_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID,
  S3_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY,
  S3_FORCE_PATH_STYLE: env.S3_FORCE_PATH_STYLE,
  S3_PUBLIC_URL: env.S3_PUBLIC_URL,
};

function clearCloudStorageEnv() {
  env.STORAGE_PROVIDER = 'auto';
  env.STORAGE_PUBLIC_BASE_URL = 'http://localhost:4000/uploads';
  env.SUPABASE_URL = '';
  env.SUPABASE_SERVICE_ROLE_KEY = '';
  env.SUPABASE_STORAGE_BUCKET = 'ultra-rapido-uploads';
  env.SUPABASE_STORAGE_PUBLIC = true;
  env.CLOUDINARY_CLOUD_NAME = '';
  env.CLOUDINARY_API_KEY = '';
  env.CLOUDINARY_API_SECRET = '';
  env.CLOUDINARY_FOLDER = 'ultra-rapido';
  env.S3_BUCKET = '';
  env.S3_REGION = 'auto';
  env.S3_ENDPOINT = '';
  env.S3_ACCESS_KEY_ID = '';
  env.S3_SECRET_ACCESS_KEY = '';
  env.S3_FORCE_PATH_STYLE = undefined;
  env.S3_PUBLIC_URL = '';
}

beforeAll(async () => {
  testDb = await createUnifiedTestDb();
  app = createApp();
});

beforeEach(() => {
  clearCloudStorageEnv();
});

afterAll(async () => {
  Object.assign(env, ORIGINAL_STORAGE_ENV);
  await testDb?.close();
});

describe('Cloud Storage Providers (Supabase, Cloudinary, S3/R2 & Health)', () => {
  it('resolves local fallback cleanly and surfaces misconfiguration in /health without breaking DB status', async () => {
    expect(resolveActiveStorageProviderName()).toBe('local');

    const healthyRes = await request(app).get('/health');
    expect(healthyRes.status).toBe(200);
    expect(healthyRes.body.storage).toBe('local');

    env.STORAGE_PROVIDER = 'supabase';
    expect(() => resolveActiveStorageProviderName()).toThrow(/SUPABASE_URL/);

    const degradedHealth = await request(app).get('/health');
    expect(degradedHealth.status).toBe(200);
    expect(degradedHealth.body.db).toBe('connected');
    expect(degradedHealth.body.storage).toBe('misconfigured');
  });

  it('auto-provisions missing Supabase bucket on upload, stores KYC document URL, and deletes cleanly', async () => {
    env.SUPABASE_URL = 'https://demo-project.supabase.co';
    env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
    env.SUPABASE_STORAGE_BUCKET = 'ultra-rapido-uploads';
    env.STORAGE_PUBLIC_BASE_URL =
      'https://ultra-rapido-customer-backend.onrender.com/uploads';

    expect(resolveActiveStorageProviderName()).toBe('supabase');

    const prisma = getPrisma();
    const user = await prisma.user.create({
      data: {
        id: 'USR_STG_1',
        fullName: 'Cloud Storage Captain',
        phone: '9876540001',
        email: 'cloudcap@example.com',
        role: 'captain',
        isPhoneVerified: true,
        isEmailVerified: true,
      },
    });
    const driver = await prisma.driver.create({
      data: {
        id: 'DRV_STG_1',
        userId: user.id,
        captainCode: 'UR-CAP-STG1',
        accountStatus: 'pending_verification',
      },
    });
    await prisma.userSession.create({
      data: {
        id: 'SES_STG_1',
        userId: user.id,
        sessionRole: 'captain',
        refreshTokenHash: 'cloud-storage-test-refresh-hash',
        expiresAt: new Date(Date.now() + 86400 * 1000),
      },
    });
    const captainToken = signAccessToken({
      userId: user.id,
      sessionId: 'SES_STG_1',
      role: 'captain',
    });

    let objectUploadCalls = 0;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input);
        const method = (init?.method || 'GET').toUpperCase();
        if (url.includes('/storage/v1/object/ultra-rapido-uploads/') && method === 'POST') {
          objectUploadCalls += 1;
          if (objectUploadCalls === 1) {
            return new Response(
              JSON.stringify({ statusCode: '404', error: 'Bucket not found' }),
              { status: 404, headers: { 'Content-Type': 'application/json' } }
            );
          }
          return new Response(JSON.stringify({ Key: 'uploaded-key' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.endsWith('/storage/v1/bucket') && method === 'POST') {
          return new Response(JSON.stringify({ name: 'ultra-rapido-uploads' }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/storage/v1/object/ultra-rapido-uploads/') && method === 'DELETE') {
          return new Response(JSON.stringify({ message: 'deleted' }), {
            status: 200,
          });
        }
        return new Response('unexpected', { status: 500 });
      });

    try {
      const uploadRes = await request(app)
        .post('/api/driver/documents')
        .set('Authorization', `Bearer ${captainToken}`)
        .field('docType', 'drivingLicense')
        .attach('file', Buffer.from('%PDF-1.4 kyc license'), {
          filename: 'license.pdf',
          contentType: 'application/pdf',
        });

      expect(uploadRes.status, JSON.stringify(uploadRes.body)).toBe(201);
      expect(uploadRes.body.frontFileKey).toMatch(
        new RegExp(`^supabase:documents/${driver.id}/.+\\.pdf$`)
      );
      expect(uploadRes.body.frontFileUrl).toMatch(
        new RegExp(
          `^https://demo-project\\.supabase\\.co/storage/v1/object/public/ultra-rapido-uploads/documents/${driver.id}/.+\\.pdf$`
        )
      );
      expect(objectUploadCalls).toBe(2);
      const firstUploadHeaders = fetchSpy.mock.calls[0]?.[1]?.headers as Record<
        string,
        string
      >;
      expect(firstUploadHeaders.apikey).toBe('sb_secret_test_key');
      expect(firstUploadHeaders.Authorization).toBeUndefined();

      env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ.legacy.service.jwt';
      const legacySaved = await storageService.saveBuffer({
        folder: 'avatars/DRV_STG_1',
        originalName: 'avatar.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('jpg-bytes'),
      });
      expect(legacySaved.provider).toBe('supabase');
      const legacyHeaders = fetchSpy.mock.calls.at(-1)?.[1]?.headers as Record<
        string,
        string
      >;
      expect(legacyHeaders.Authorization).toBe('Bearer eyJ.legacy.service.jwt');

      const delRes = await request(app)
        .delete(`/api/driver/documents/${uploadRes.body.id}`)
        .set('Authorization', `Bearer ${captainToken}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body.deleted).toBe(true);
      expect(
        fetchSpy.mock.calls.some(
          ([u, i]) =>
            String(u).includes('/storage/v1/object/ultra-rapido-uploads/') &&
            i?.method === 'DELETE'
        )
      ).toBe(true);

      // Ensure all frontend KYC document type aliases are accepted cleanly
      const frontendAliases: Array<[string, string]> = [
        ['drivingLicence', 'driving_license'],
        ['aadhaarCard', 'identity_aadhaar_pan'],
        ['panCard', 'identity_aadhaar_pan'],
        ['vehicleRc', 'vehicle_rc'],
        ['insurance', 'vehicle_insurance'],
        ['profilePhoto', 'profile_photo'],
        ['selfieId', 'profile_photo'],
      ];
      for (const [sentType, expectedType] of frontendAliases) {
        const aliasRes = await request(app)
          .post('/api/driver/documents')
          .set('Authorization', `Bearer ${captainToken}`)
          .field('docType', sentType)
          .attach('file', Buffer.from('fake-jpeg'), {
            filename: `${sentType}.jpg`,
            contentType: 'image/jpeg',
          });
        expect(aliasRes.status, `${sentType}: ${JSON.stringify(aliasRes.body)}`).toBe(201);
        expect(aliasRes.body.documentType).toBe(expectedType);
        expect(aliasRes.body.frontFileUrl).toContain('supabase.co/storage/v1/object/public/');
      }

      // Customer avatar photo upload (/api/v1/users/me/photo) rejects PDF and persists Supabase URL
      const custUser = await prisma.user.create({
        data: {
          id: 'USR_CUST_PHOTO_1',
          fullName: 'Photo Customer',
          phone: '9876540099',
          email: 'photocust@example.com',
          role: 'customer',
          isPhoneVerified: true,
          isEmailVerified: true,
        },
      });
      await prisma.userSession.create({
        data: {
          id: 'SES_CUST_PHOTO_1',
          userId: custUser.id,
          sessionRole: 'customer',
          refreshTokenHash: 'cust-photo-refresh-hash',
          expiresAt: new Date(Date.now() + 86400 * 1000),
        },
      });
      const custToken = signAccessToken({
        userId: custUser.id,
        sessionId: 'SES_CUST_PHOTO_1',
        role: 'customer',
      });

      const pdfReject = await request(app)
        .post('/api/v1/users/me/photo')
        .set('Authorization', `Bearer ${custToken}`)
        .attach('photo', Buffer.from('%PDF-1.4 bad'), {
          filename: 'doc.pdf',
          contentType: 'application/pdf',
        });
      expect(pdfReject.status).toBe(400);

      const photoRes = await request(app)
        .post('/api/v1/users/me/photo')
        .set('Authorization', `Bearer ${custToken}`)
        .attach('photo', Buffer.from('fake-png-bytes'), {
          filename: 'avatar.png',
          contentType: 'image/png',
        });
      expect(photoRes.status, JSON.stringify(photoRes.body)).toBe(201);
      expect(photoRes.body.provider).toBe('supabase');
      expect(photoRes.body.avatarUrl).toMatch(
        new RegExp(`^https://demo-project\\.supabase\\.co/storage/v1/object/public/ultra-rapido-uploads/avatars/${custUser.id}/.+\\.png$`)
      );

      const meRes = await request(app)
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${custToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.avatarUrl).toBe(photoRes.body.avatarUrl);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('signs Cloudinary uploads & destroy calls accurately', async () => {
    env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
    env.CLOUDINARY_API_KEY = '123456';
    env.CLOUDINARY_API_SECRET = 'secret-xyz';
    expect(resolveActiveStorageProviderName()).toBe('cloudinary');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.endsWith('/image/upload') || url.endsWith('/auto/upload')) {
          return new Response(
            JSON.stringify({
              secure_url:
                'https://res.cloudinary.com/demo-cloud/image/upload/v1/ultra-rapido/avatars/DRV1/abc.jpg',
              public_id: 'ultra-rapido/avatars/DRV1/abc',
              resource_type: 'image',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.endsWith('/image/destroy')) {
          return new Response(JSON.stringify({ result: 'ok' }), { status: 200 });
        }
        return new Response('unexpected', { status: 500 });
      });

    try {
      const saved = await storageService.saveBuffer({
        folder: 'avatars/DRV1',
        originalName: 'portrait.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('fake-jpeg-bytes'),
      });
      expect(saved.provider).toBe('cloudinary');
      expect(saved.fileKey).toBe('cloudinary:image:ultra-rapido/avatars/DRV1/abc');
      expect(saved.publicUrl).toContain('https://res.cloudinary.com/demo-cloud/');

      await storageService.deleteFile(saved.fileKey);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://api.cloudinary.com/v1_1/demo-cloud/image/destroy',
        expect.objectContaining({ method: 'POST' })
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('signs S3/R2 SigV4 PUT & DELETE requests and respects S3_PUBLIC_URL overrides', async () => {
    env.S3_BUCKET = 'rapido-kyc-prod';
    env.S3_REGION = 'auto';
    env.S3_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com';
    env.S3_ACCESS_KEY_ID = 'r2-access-key';
    env.S3_SECRET_ACCESS_KEY = 'r2-secret-key';
    env.S3_PUBLIC_URL = 'https://cdn.ultrarapido.in';
    expect(resolveActiveStorageProviderName()).toBe('s3');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('', { status: 200 }));

    try {
      const saved = await storageService.saveBuffer({
        folder: 'vehicles/DRV1/VEH1',
        originalName: 'rc.png',
        mimeType: 'image/png',
        buffer: Buffer.from('fake-png-bytes'),
      });

      expect(saved.provider).toBe('s3');
      expect(saved.fileKey).toMatch(/^s3:vehicles\/DRV1\/VEH1\/.+\.png$/);
      expect(saved.publicUrl).toMatch(
        /^https:\/\/cdn\.ultrarapido\.in\/vehicles\/DRV1\/VEH1\/.+\.png$/
      );

      const putCall = fetchSpy.mock.calls[0];
      expect(String(putCall[0])).toMatch(
        /^https:\/\/acct123\.r2\.cloudflarestorage\.com\/rapido-kyc-prod\/vehicles\/DRV1\/VEH1\/.+\.png$/
      );
      const headers = putCall[1]?.headers as Record<string, string>;
      expect(headers.Authorization).toMatch(
        /^AWS4-HMAC-SHA256 Credential=r2-access-key\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=/
      );
      expect(headers['x-amz-content-sha256']).toHaveLength(64);

      await storageService.deleteFile(saved.fileKey);
      expect(fetchSpy.mock.calls[1]?.[1]).toEqual(
        expect.objectContaining({ method: 'DELETE' })
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
