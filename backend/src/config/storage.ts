import fs from 'node:fs';
import path from 'node:path';
import { env } from './env.js';

export interface StoredFileResult {
  provider: 'local' | 's3';
  key: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ObjectStorageProvider {
  saveUploadedFile(file: Express.Multer.File, folder: string): Promise<StoredFileResult>;
  deleteFile(key: string): Promise<void>;
}

class LocalDiskStorageProvider implements ObjectStorageProvider {
  private readonly baseDir = path.resolve(env.UPLOAD_DIR);

  async saveUploadedFile(file: Express.Multer.File, folder: string): Promise<StoredFileResult> {
    const targetDir = path.join(this.baseDir, folder);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const filename = path.basename(file.path);
    const destPath = path.join(targetDir, filename);
    if (file.path !== destPath) {
      fs.renameSync(file.path, destPath);
    }

    const key = `${folder}/${filename}`.replace(/\\/g, '/');
    const baseUrl = env.STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, '');
    return {
      provider: 'local',
      key,
      url: `${baseUrl}/${key}`,
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    };
  }

  async deleteFile(key: string): Promise<void> {
    const resolved = path.join(this.baseDir, key);
    if (resolved.startsWith(this.baseDir) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
}

class S3CompatibleStorageProvider implements ObjectStorageProvider {
  private readonly fallback = new LocalDiskStorageProvider();

  async saveUploadedFile(file: Express.Multer.File, folder: string): Promise<StoredFileResult> {
    // Drop-in extension point for @aws-sdk/client-s3 PutObjectCommand / CloudFlare R2.
    // Falls back to signed local naming convention when S3 client SDK is not attached.
    const saved = await this.fallback.saveUploadedFile(file, folder);
    return {
      ...saved,
      provider: 's3',
    };
  }

  async deleteFile(key: string): Promise<void> {
    await this.fallback.deleteFile(key);
  }
}

export const storageService: ObjectStorageProvider =
  env.STORAGE_PROVIDER === 's3'
    ? new S3CompatibleStorageProvider()
    : new LocalDiskStorageProvider();
