import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface StoredObject {
  key: string;
  url: string;
  contentType: string;
  size: number;
}

export interface StoragePort {
  put(input: {
    organizationId: string;
    folder: string;
    fileName: string;
    contentType: string;
    buffer: Buffer;
  }): Promise<StoredObject>;
  /** Reads bytes the API stored. Returns null when the key is missing or escapes the store. */
  read(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
}

function localPath(key: string) {
  if (!key || key.includes('..')) return null;
  const root = path.resolve(process.cwd(), 'uploads');
  const full = path.resolve(root, key);
  const relative = path.relative(root, full);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return full;
}

/** Local adapter — stores under uploads/. An S3 adapter can replace this class later. */
export class LocalStorageAdapter implements StoragePort {
  async put(input: {
    organizationId: string;
    folder: string;
    fileName: string;
    contentType: string;
    buffer: Buffer;
  }): Promise<StoredObject> {
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 80) || 'file';
    const key = path.posix.join(input.organizationId, input.folder, `${Date.now()}-${safeName}`);
    const fullPath = path.join(process.cwd(), 'uploads', key);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, input.buffer);
    return {
      key,
      url: `/uploads/${key}`,
      contentType: input.contentType,
      size: input.buffer.length,
    };
  }

  async read(key: string) {
    const fullPath = localPath(key);
    if (!fullPath) return null;
    return readFile(fullPath).catch(() => null);
  }

  async delete(key: string) {
    const fullPath = localPath(key);
    if (!fullPath) return;
    await unlink(fullPath).catch(() => undefined);
  }
}
