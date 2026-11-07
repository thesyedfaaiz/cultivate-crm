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
  delete(key: string): Promise<void>;
}

/** Local adapter — stores under uploads/. Replace with S3 later. */
export class LocalStorageAdapter implements StoragePort {
  async put(input: {
    organizationId: string;
    folder: string;
    fileName: string;
    contentType: string;
    buffer: Buffer;
  }): Promise<StoredObject> {
    const { mkdir, writeFile } = await import('fs/promises');
    const path = await import('path');
    const key = path.posix.join(input.organizationId, input.folder, `${Date.now()}-${input.fileName}`);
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

  async delete(key: string) {
    const { unlink } = await import('fs/promises');
    const path = await import('path');
    const fullPath = path.join(process.cwd(), 'uploads', key);
    await unlink(fullPath).catch(() => undefined);
  }
}
