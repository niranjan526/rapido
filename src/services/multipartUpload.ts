import { Platform } from 'react-native';

export interface UploadFileDescriptor {
  uri: string;
  name: string;
  mimeType?: string | null;
  webFile?: Blob | null;
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

function inferMimeType(name: string, explicit?: string | null): string {
  const trimmed = explicit?.trim().toLowerCase();
  if (trimmed && trimmed.includes('/')) {
    return trimmed === 'image/jpg' ? 'image/jpeg' : trimmed;
  }
  const dotIdx = name.lastIndexOf('.');
  if (dotIdx >= 0) {
    const ext = name.slice(dotIdx).toLowerCase();
    if (EXTENSION_MIME_MAP[ext]) {
      return EXTENSION_MIME_MAP[ext];
    }
  }
  return 'image/jpeg';
}

/**
 * Appends a file to `FormData` cleanly across both native React Native (`{ uri, name, type }`)
 * and Web browsers (using `webFile` when available or fetching `blob:`/`data:` URIs).
 */
export async function appendFormDataFile(
  form: FormData,
  fieldName: string,
  file: UploadFileDescriptor
): Promise<void> {
  const mimeType = inferMimeType(file.name, file.mimeType ?? file.webFile?.type);

  if (Platform.OS === 'web') {
    let blob: Blob;
    if (typeof Blob !== 'undefined' && file.webFile instanceof Blob) {
      blob = file.webFile;
    } else if (file.uri) {
      const response = await fetch(file.uri);
      if (!response.ok) {
        throw new Error(`Unable to read selected file '${file.name}' for upload.`);
      }
      blob = await response.blob();
    } else {
      throw new Error('Selected file is missing a readable URI.');
    }
    const typedBlob =
      blob.type === mimeType ? blob : blob.slice(0, blob.size, mimeType);
    form.append(fieldName, typedBlob, file.name);
    return;
  }

  if (!file.uri) {
    throw new Error('Selected file is missing a readable URI.');
  }

  form.append(fieldName, {
    uri: file.uri,
    name: file.name,
    type: mimeType,
  } as unknown as Blob);
}
