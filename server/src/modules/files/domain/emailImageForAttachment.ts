import sharp from 'sharp';

/** Provider-safe limits for SMTP attachments (Gmail ~25 MB total; we stay conservative). */
export const EMAIL_ATTACHMENT_MAX_PER_FILE_BYTES = 3 * 1024 * 1024;
export const EMAIL_ATTACHMENT_MAX_TOTAL_BYTES = 8 * 1024 * 1024;

const MAX_LONG_EDGE_PX = 1920;
const JPEG_QUALITIES = [82, 72, 62, 52] as const;
const REDUCED_LONG_EDGE_PX = 1280;

export type EmailImageAttachment = {
  buffer: Buffer;
  contentType: string;
  filename: string;
  compressed: boolean;
};

function attachmentFilename(originalName: string) {
  const base = (originalName.split(/[/\\]/).pop() || 'photo').replace(/\.[^.]+$/, '');
  const safe = base.replace(/[^\w.\- ()]+/g, '').slice(0, 160) || 'photo';
  return `${safe}.jpg`;
}

async function encodeJpeg(buffer: Buffer, longEdge: number, quality: number) {
  return sharp(buffer, { failOn: 'none' })
    .rotate()
    .resize({
      width: longEdge,
      height: longEdge,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
}

/**
 * Produce an email-sized JPEG preview. Returns null when the image cannot be reduced enough.
 */
export async function buildEmailImageAttachment(input: {
  buffer: Buffer;
  contentType: string;
  originalName: string;
  maxBytes?: number;
}): Promise<EmailImageAttachment | null> {
  const maxBytes = input.maxBytes ?? EMAIL_ATTACHMENT_MAX_PER_FILE_BYTES;
  const { buffer, contentType, originalName } = input;

  if (!contentType.startsWith('image/')) return null;

  if (
    contentType === 'image/jpeg' &&
    buffer.length <= maxBytes
  ) {
    try {
      const meta = await sharp(buffer).metadata();
      const w = meta.width ?? 0;
      const h = meta.height ?? 0;
      if (w <= MAX_LONG_EDGE_PX && h <= MAX_LONG_EDGE_PX) {
        return {
          buffer,
          contentType: 'image/jpeg',
          filename: originalName,
          compressed: false,
        };
      }
    } catch {
      /* fall through to re-encode */
    }
  }

  for (const longEdge of [MAX_LONG_EDGE_PX, REDUCED_LONG_EDGE_PX]) {
    for (const quality of JPEG_QUALITIES) {
      try {
        const out = await encodeJpeg(buffer, longEdge, quality);
        if (out.length <= maxBytes) {
          return {
            buffer: out,
            contentType: 'image/jpeg',
            filename: attachmentFilename(originalName),
            compressed: true,
          };
        }
      } catch (error) {
        console.error('[email-media] image encode failed', originalName, error);
        return null;
      }
    }
  }

  return null;
}