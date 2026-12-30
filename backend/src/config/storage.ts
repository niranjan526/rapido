import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../utils/errors.js';
import { env } from './env.js';

export type ActiveStorageProviderName =
  | 'supabase'
  | 'cloudinary'
  | 's3'
  | 'local';

export interface StoredFileResult {
  fileKey: string;
  publicUrl: string;
  sizeBytes: number;
  mimeType: string;
  originalName: string;
  provider?: ActiveStorageProviderName;
}

export interface StorageProvider {
  saveBuffer(params: {
    folder: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileResult>;
  deleteFile(fileKey: string): Promise<void>;
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const CLOUD_TIMEOUT_MS = 30000;

function sanitizeExtension(filename: string, mimeType: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext && /^[.][a-z0-9]{1,8}$/.test(ext)) {
    return ext;
  }
  return MIME_EXTENSIONS[mimeType] ?? '.bin';
}

function sanitizeFolderPath(rawFolder: string): string {
  const segments = rawFolder
    .split(/[\\/]+/)
    .map((segment) => segment.replace(/[^a-zA-Z0-9_-]/g, ''))
    .filter((segment) => Boolean(segment) && segment !== '.' && segment !== '..');
  return segments.length > 0 ? segments.join('/') : 'uploads';
}

function generateObjectMeta(params: {
  folder: string;
  originalName: string;
  mimeType: string;
}) {
  const safeFolder = sanitizeFolderPath(params.folder);
  const ext = sanitizeExtension(params.originalName, params.mimeType);
  const id = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const filename = `${id}${ext}`;
  const objectKey = `${safeFolder}/${filename}`;
  return { safeFolder, id, ext, filename, objectKey };
}

function encodeObjectPath(key: string): string {
  return key
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function resolveCloudPublicOverride(): string | null {
  const s3Public = env.S3_PUBLIC_URL.trim().replace(/\/+$/, '');
  if (s3Public) return s3Public;

  const base = env.STORAGE_PUBLIC_BASE_URL.trim().replace(/\/+$/, '');
  if (!base || base.includes('localhost') || base.endsWith('/uploads')) {
    return null;
  }
  return base;
}

function hasSupabaseCredentials(): boolean {
  return Boolean(env.SUPABASE_URL.trim() && env.SUPABASE_SERVICE_ROLE_KEY.trim());
}

function hasCloudinaryCredentials(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME.trim() &&
      env.CLOUDINARY_API_KEY.trim() &&
      env.CLOUDINARY_API_SECRET.trim()
  );
}

function hasS3Credentials(): boolean {
  return Boolean(
    env.S3_BUCKET.trim() &&
      env.S3_ACCESS_KEY_ID.trim() &&
      env.S3_SECRET_ACCESS_KEY.trim()
  );
}

export function resolveActiveStorageProviderName(): ActiveStorageProviderName {
  const requested = env.STORAGE_PROVIDER;
  if (requested === 'supabase') {
    if (!hasSupabaseCredentials()) {
      throw new AppError(
        503,
        'STORAGE_PROVIDER_MISCONFIGURED',
        'STORAGE_PROVIDER=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
      );
    }
    return 'supabase';
  }
  if (requested === 'cloudinary') {
    if (!hasCloudinaryCredentials()) {
      throw new AppError(
        503,
        'STORAGE_PROVIDER_MISCONFIGURED',
        'STORAGE_PROVIDER=cloudinary requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
      );
    }
    return 'cloudinary';
  }
  if (requested === 's3') {
    if (!hasS3Credentials()) {
      throw new AppError(
        503,
        'STORAGE_PROVIDER_MISCONFIGURED',
        'STORAGE_PROVIDER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.'
      );
    }
    return 's3';
  }
  if (requested === 'local') {
    return 'local';
  }

  if (hasSupabaseCredentials()) return 'supabase';
  if (hasCloudinaryCredentials()) return 'cloudinary';
  if (hasS3Credentials()) return 's3';
  return 'local';
}

export function getStorageHealthLabel(): ActiveStorageProviderName | 'misconfigured' {
  try {
    return resolveActiveStorageProviderName();
  } catch {
    return 'misconfigured';
  }
}

async function fetchStorageApi(
  url: string,
  init: RequestInit,
  providerLabel: string
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error';
    throw new AppError(
      502,
      'STORAGE_UPLOAD_FAILED',
      `${providerLabel} request failed: ${detail}`
    );
  }
}

class LocalDiskStorageProvider implements StorageProvider {
  async saveBuffer(params: {
    folder: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileResult> {
    const { safeFolder, filename, objectKey } = generateObjectMeta(params);
    const targetDir = path.join(env.UPLOAD_ABSOLUTE_DIR, safeFolder);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(path.join(targetDir, filename), params.buffer);

    const baseUrl = env.STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, '');
    return {
      fileKey: objectKey,
      publicUrl: `${baseUrl}/${objectKey}`,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
      originalName: params.originalName,
      provider: 'local',
    };
  }

  async deleteFile(fileKey: string): Promise<void> {
    const normalized = path.normalize(fileKey).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(env.UPLOAD_ABSOLUTE_DIR, normalized);
    await fs.rm(fullPath, { force: true });
  }
}

function buildSupabaseHeaders(
  serviceKey: string,
  extraHeaders?: Record<string, string>
): Record<string, string> {
  // New opaque `sb_secret_...` keys must only be sent via `apikey`; legacy JWTs (`eyJ...`) also use Bearer.
  const isOpaqueSecretKey = serviceKey.startsWith('sb_secret_');
  return {
    apikey: serviceKey,
    ...(isOpaqueSecretKey ? {} : { Authorization: `Bearer ${serviceKey}` }),
    ...extraHeaders,
  };
}

async function ensureSupabaseBucket(
  supabaseUrl: string,
  serviceKey: string,
  bucket: string,
  isPublic: boolean
): Promise<void> {
  const res = await fetchStorageApi(
    `${supabaseUrl}/storage/v1/bucket`,
    {
      method: 'POST',
      headers: buildSupabaseHeaders(serviceKey, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        id: bucket,
        name: bucket,
        public: isPublic,
        file_size_limit: env.MAX_UPLOAD_FILE_BYTES,
      }),
    },
    'Supabase Storage'
  );
  // 200/201 created, 409 already exists
  if (!res.ok && res.status !== 409) {
    const errText = await res.text().catch(() => '');
    throw new AppError(
      502,
      'STORAGE_UPLOAD_FAILED',
      `Unable to provision Supabase bucket '${bucket}' (${res.status}): ${errText || res.statusText}`
    );
  }
}

class SupabaseStorageProvider implements StorageProvider {
  async saveBuffer(params: {
    folder: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileResult> {
    const supabaseUrl = env.SUPABASE_URL.trim().replace(/\/+$/, '');
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY.trim();
    const bucket = env.SUPABASE_STORAGE_BUCKET.trim() || 'ultra-rapido-uploads';
    const isPublic = env.SUPABASE_STORAGE_PUBLIC;
    const { objectKey } = generateObjectMeta(params);
    const encodedKey = encodeObjectPath(objectKey);
    const uploadUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedKey}`;

    const uploadHeaders = buildSupabaseHeaders(serviceKey, {
      'Content-Type': params.mimeType,
      'x-upsert': 'true',
    });

    let response = await fetchStorageApi(
      uploadUrl,
      {
        method: 'POST',
        headers: uploadHeaders,
        body: new Uint8Array(params.buffer),
      },
      'Supabase Storage'
    );

    if (!response.ok && (response.status === 404 || response.status === 400)) {
      const errText = await response.text().catch(() => '');
      if (/bucket not found/i.test(errText)) {
        await ensureSupabaseBucket(supabaseUrl, serviceKey, bucket, isPublic);
        response = await fetchStorageApi(
          uploadUrl,
          {
            method: 'POST',
            headers: uploadHeaders,
            body: new Uint8Array(params.buffer),
          },
          'Supabase Storage'
        );
      } else {
        throw new AppError(
          502,
          'STORAGE_UPLOAD_FAILED',
          `Supabase Storage upload failed (${response.status}): ${errText || response.statusText}`
        );
      }
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new AppError(
        502,
        'STORAGE_UPLOAD_FAILED',
        `Supabase Storage upload failed (${response.status}): ${errText || response.statusText}`
      );
    }

    const customBase = resolveCloudPublicOverride();
    const visibilitySegment = isPublic ? 'public' : 'authenticated';
    const publicUrl = customBase
      ? `${customBase}/${objectKey}`
      : `${supabaseUrl}/storage/v1/object/${visibilitySegment}/${encodeURIComponent(bucket)}/${encodedKey}`;

    return {
      fileKey: `supabase:${objectKey}`,
      publicUrl,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
      originalName: params.originalName,
      provider: 'supabase',
    };
  }

  async deleteFile(fileKey: string): Promise<void> {
    if (!hasSupabaseCredentials()) return;
    const supabaseUrl = env.SUPABASE_URL.trim().replace(/\/+$/, '');
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY.trim();
    const bucket = env.SUPABASE_STORAGE_BUCKET.trim() || 'ultra-rapido-uploads';
    const rawKey = fileKey.replace(/^supabase:/, '');
    const deleteUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeObjectPath(rawKey)}`;
    const response = await fetchStorageApi(
      deleteUrl,
      {
        method: 'DELETE',
        headers: buildSupabaseHeaders(serviceKey),
      },
      'Supabase Storage'
    );
    if (!response.ok && response.status !== 404) {
      const errText = await response.text().catch(() => '');
      throw new AppError(
        502,
        'STORAGE_UPLOAD_FAILED',
        `Supabase Storage delete failed (${response.status}): ${errText || response.statusText}`
      );
    }
  }
}

function signCloudinaryParams(
  paramsToSign: Record<string, string | number>,
  apiSecret: string
): string {
  const serialized = Object.keys(paramsToSign)
    .filter((key) => paramsToSign[key] !== '' && paramsToSign[key] !== undefined)
    .sort()
    .map((key) => `${key}=${paramsToSign[key]}`)
    .join('&');
  return crypto
    .createHash('sha1')
    .update(`${serialized}${apiSecret}`)
    .digest('hex');
}

class CloudinaryStorageProvider implements StorageProvider {
  async saveBuffer(params: {
    folder: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileResult> {
    const cloudName = env.CLOUDINARY_CLOUD_NAME.trim();
    const apiKey = env.CLOUDINARY_API_KEY.trim();
    const apiSecret = env.CLOUDINARY_API_SECRET.trim();
    const baseFolder = sanitizeFolderPath(env.CLOUDINARY_FOLDER || 'ultra-rapido');
    const { safeFolder, id, filename } = generateObjectMeta(params);
    const fullFolder = `${baseFolder}/${safeFolder}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const resourceType = params.mimeType === 'application/pdf' ? 'raw' : 'auto';
    const publicId = resourceType === 'raw' ? filename : id;

    const signature = signCloudinaryParams(
      {
        folder: fullFolder,
        public_id: publicId,
        timestamp,
      },
      apiSecret
    );

    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(params.buffer)], { type: params.mimeType }),
      params.originalName || filename
    );
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', fullFolder);
    form.append('public_id', publicId);
    form.append('signature', signature);

    const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`;
    const response = await fetchStorageApi(
      uploadUrl,
      {
        method: 'POST',
        body: form,
      },
      'Cloudinary'
    );

    const payload = (await response.json().catch(() => ({}))) as {
      secure_url?: string;
      public_id?: string;
      resource_type?: string;
      error?: { message?: string };
    };

    if (!response.ok || !payload.secure_url || !payload.public_id) {
      throw new AppError(
        502,
        'STORAGE_UPLOAD_FAILED',
        payload.error?.message ||
          `Cloudinary upload failed (${response.status}).`
      );
    }

    const storedType = payload.resource_type || 'image';
    return {
      fileKey: `cloudinary:${storedType}:${payload.public_id}`,
      publicUrl: payload.secure_url,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
      originalName: params.originalName,
      provider: 'cloudinary',
    };
  }

  async deleteFile(fileKey: string): Promise<void> {
    if (!hasCloudinaryCredentials()) return;
    const cloudName = env.CLOUDINARY_CLOUD_NAME.trim();
    const apiKey = env.CLOUDINARY_API_KEY.trim();
    const apiSecret = env.CLOUDINARY_API_SECRET.trim();

    let resourceType = 'image';
    let publicId = fileKey;
    const prefixed = /^cloudinary:([^:]+):(.+)$/.exec(fileKey);
    if (prefixed) {
      resourceType = prefixed[1];
      publicId = prefixed[2];
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams(
      {
        invalidate: 'true',
        public_id: publicId,
        timestamp,
      },
      apiSecret
    );

    const body = new URLSearchParams({
      public_id: publicId,
      api_key: apiKey,
      timestamp: String(timestamp),
      invalidate: 'true',
      signature,
    });

    const response = await fetchStorageApi(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${encodeURIComponent(resourceType)}/destroy`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      },
      'Cloudinary'
    );

    if (!response.ok && response.status !== 404) {
      const errText = await response.text().catch(() => '');
      throw new AppError(
        502,
        'STORAGE_UPLOAD_FAILED',
        `Cloudinary destroy failed (${response.status}): ${errText || response.statusText}`
      );
    }
  }
}

function hmacSha256(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: crypto.BinaryLike): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function buildS3Target(objectKey: string) {
  const bucket = env.S3_BUCKET.trim();
  const region = env.S3_REGION.trim() || 'auto';
  const rawEndpoint = env.S3_ENDPOINT.trim().replace(/\/+$/, '');
  const forcePathStyle =
    env.S3_FORCE_PATH_STYLE ?? Boolean(rawEndpoint);

  const encodedKey = objectKey
    .split('/')
    .map((segment) => encodeRfc3986(segment))
    .join('/');

  if (rawEndpoint) {
    const endpointUrl = new URL(
      /^https?:\/\//i.test(rawEndpoint) ? rawEndpoint : `https://${rawEndpoint}`
    );
    const basePath = endpointUrl.pathname.replace(/\/+$/, '');
    if (forcePathStyle) {
      const canonicalUri = `${basePath}/${encodeRfc3986(bucket)}/${encodedKey}`;
      return {
        region,
        bucket,
        host: endpointUrl.host,
        canonicalUri,
        requestUrl: `${endpointUrl.origin}${canonicalUri}`,
        defaultPublicUrl: `${endpointUrl.origin}${canonicalUri}`,
      };
    }
    const virtualHost = `${bucket}.${endpointUrl.host}`;
    const canonicalUri = `${basePath}/${encodedKey}`;
    return {
      region,
      bucket,
      host: virtualHost,
      canonicalUri,
      requestUrl: `${endpointUrl.protocol}//${virtualHost}${canonicalUri}`,
      defaultPublicUrl: `${endpointUrl.protocol}//${virtualHost}${canonicalUri}`,
    };
  }

  const awsRegion = region === 'auto' ? 'us-east-1' : region;
  const virtualHost = `${bucket}.s3.${awsRegion}.amazonaws.com`;
  const canonicalUri = `/${encodedKey}`;
  return {
    region: awsRegion,
    bucket,
    host: virtualHost,
    canonicalUri,
    requestUrl: `https://${virtualHost}${canonicalUri}`,
    defaultPublicUrl: `https://${virtualHost}${canonicalUri}`,
  };
}

function buildS3SignedHeaders(params: {
  method: 'PUT' | 'DELETE';
  host: string;
  canonicalUri: string;
  region: string;
  payload: Buffer;
  contentType?: string;
}): Record<string, string> {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.payload);

  const headerMap: Record<string, string> = {
    host: params.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.contentType) {
    headerMap['content-type'] = params.contentType;
  }

  const sortedHeaderKeys = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((key) => `${key}:${headerMap[key].trim()}\n`)
    .join('');
  const signedHeaders = sortedHeaderKeys.join(';');

  const canonicalRequest = [
    params.method,
    params.canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${env.S3_SECRET_ACCESS_KEY.trim()}`, dateStamp);
  const kRegion = hmacSha256(kDate, params.region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${env.S3_ACCESS_KEY_ID.trim()}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const outbound: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
  if (params.contentType) {
    outbound['Content-Type'] = params.contentType;
  }
  return outbound;
}

class S3CompatibleStorageProvider implements StorageProvider {
  async saveBuffer(params: {
    folder: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileResult> {
    const { objectKey } = generateObjectMeta(params);
    const target = buildS3Target(objectKey);
    const headers = buildS3SignedHeaders({
      method: 'PUT',
      host: target.host,
      canonicalUri: target.canonicalUri,
      region: target.region,
      payload: params.buffer,
      contentType: params.mimeType,
    });

    const response = await fetchStorageApi(
      target.requestUrl,
      {
        method: 'PUT',
        headers,
        body: new Uint8Array(params.buffer),
      },
      'S3 Storage'
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new AppError(
        502,
        'STORAGE_UPLOAD_FAILED',
        `S3 upload failed (${response.status}): ${errText || response.statusText}`
      );
    }

    const customBase = resolveCloudPublicOverride();
    return {
      fileKey: `s3:${objectKey}`,
      publicUrl: customBase ? `${customBase}/${objectKey}` : target.defaultPublicUrl,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
      originalName: params.originalName,
      provider: 's3',
    };
  }

  async deleteFile(fileKey: string): Promise<void> {
    if (!hasS3Credentials()) return;
    const objectKey = fileKey.replace(/^s3:/, '');
    const target = buildS3Target(objectKey);
    const headers = buildS3SignedHeaders({
      method: 'DELETE',
      host: target.host,
      canonicalUri: target.canonicalUri,
      region: target.region,
      payload: Buffer.alloc(0),
    });

    const response = await fetchStorageApi(
      target.requestUrl,
      {
        method: 'DELETE',
        headers,
      },
      'S3 Storage'
    );
    if (!response.ok && response.status !== 404 && response.status !== 204) {
      const errText = await response.text().catch(() => '');
      throw new AppError(
        502,
        'STORAGE_UPLOAD_FAILED',
        `S3 delete failed (${response.status}): ${errText || response.statusText}`
      );
    }
  }
}

const providers: Record<ActiveStorageProviderName, StorageProvider> = {
  local: new LocalDiskStorageProvider(),
  supabase: new SupabaseStorageProvider(),
  cloudinary: new CloudinaryStorageProvider(),
  s3: new S3CompatibleStorageProvider(),
};

function resolveDeleteTarget(fileKey: string): StorageProvider {
  if (fileKey.startsWith('supabase:') && hasSupabaseCredentials()) {
    return providers.supabase;
  }
  if (fileKey.startsWith('cloudinary:') && hasCloudinaryCredentials()) {
    return providers.cloudinary;
  }
  if (fileKey.startsWith('s3:') && hasS3Credentials()) {
    return providers.s3;
  }
  return providers.local;
}

export const storageService: StorageProvider = {
  async saveBuffer(params) {
    const active = resolveActiveStorageProviderName();
    return providers[active].saveBuffer(params);
  },
  async deleteFile(fileKey) {
    const target = resolveDeleteTarget(fileKey);
    return target.deleteFile(fileKey);
  },
};
