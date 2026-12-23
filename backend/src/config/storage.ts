import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from './env.js';

export interface StoredFileResult {
  fileKey: string;
  publicUrl: string;
  sizeBytes: number;
  mimeType: string;
  originalName: string;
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

function sanitizeExtension(filename: string, mimeType: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext && /^[.][a-z0-9]{1,8}$/.test(ext)) {
    return ext;
  }
  const map: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
  };
  return map[mimeType] ?? '.bin';
}

class LocalDiskStorageProvider implements StorageProvider {
  async saveBuffer(params: {
    folder: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<StoredFileResult> {
    const safeFolder = params.folder.replace(/[^a-zA-Z0-9_-]/g, '');
    const targetDir = path.join(env.UPLOAD_ABSOLUTE_DIR, safeFolder);
    await fs.mkdir(targetDir, { recursive: true });

    const ext = sanitizeExtension(params.originalName, params.mimeType);
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const fullPath = path.join(targetDir, filename);
    await fs.writeFile(fullPath, params.buffer);

    const fileKey = `${safeFolder}/${filename}`;
    const baseUrl = env.STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, '');
    return {
      fileKey,
      publicUrl: `${baseUrl}/${fileKey}`,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
      originalName: params.originalName,
    };
  }

  async deleteFile(fileKey: string): Promise<void> {
    const normalized = path.normalize(fileKey).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(env.UPLOAD_ABSOLUTE_DIR, normalized);
    await fs.rm(fullPath, { force: true });
  }
}

export const storageService: StorageProvider = new LocalDiskStorageProvider();
