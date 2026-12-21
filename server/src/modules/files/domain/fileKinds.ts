export const FILE_PURPOSES = ['stage_photo', 'client_document', 'contract_file', 'drawing'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

const IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const;

const STAGE_MEDIA_TYPES = {
  ...IMAGE_TYPES,
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
} as const;

const DOCUMENT_TYPES = {
  ...IMAGE_TYPES,
  'application/pdf': 'pdf',
} as const;

export function sniffedType(buffer: Buffer): string | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  const isoBmff = sniffIsoBmffVideo(buffer);
  if (isoBmff) return isoBmff;
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'video/webm';
  }
  return null;
}

/** MP4/MOV: `ftyp` is not always at byte offset 4 (leading `free` / `wide` boxes). */
function sniffIsoBmffVideo(buffer: Buffer): 'video/mp4' | 'video/quicktime' | null {
  const scanEnd = Math.min(buffer.length, 64 * 1024);
  for (let offset = 0; offset + 12 <= scanEnd; offset += 1) {
    if (buffer.subarray(offset, offset + 4).toString('ascii') !== 'ftyp') continue;
    const brand = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    if (brand.startsWith('qt')) return 'video/quicktime';
    return 'video/mp4';
  }
  return null;
}

export function extensionFor(purpose: FilePurpose, contentType: string) {
  const table = purpose === 'stage_photo' ? STAGE_MEDIA_TYPES : DOCUMENT_TYPES;
  return table[contentType as keyof typeof table] ?? null;
}

export function uploadPermission(purpose: FilePurpose) {
  if (purpose === 'stage_photo') return 'media.upload';
  if (purpose === 'client_document') return 'clients.update';
  if (purpose === 'drawing') return 'drawings.upload';
  return 'contracts.manage';
}

export function viewPermission(purpose: FilePurpose) {
  if (purpose === 'stage_photo') return 'projects.view';
  if (purpose === 'client_document') return 'clients.view';
  if (purpose === 'drawing') return 'drawings.view';
  return 'contracts.view';
}
