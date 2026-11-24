export const FILE_PURPOSES = ['stage_photo', 'client_document', 'contract_file'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

const IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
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
  return null;
}

export function extensionFor(purpose: FilePurpose, contentType: string) {
  const table = purpose === 'stage_photo' ? IMAGE_TYPES : DOCUMENT_TYPES;
  return table[contentType as keyof typeof table] ?? null;
}

export function uploadPermission(purpose: FilePurpose) {
  if (purpose === 'stage_photo') return 'media.upload';
  if (purpose === 'client_document') return 'clients.update';
  return 'contracts.manage';
}

export function viewPermission(purpose: FilePurpose) {
  if (purpose === 'stage_photo') return 'projects.view';
  if (purpose === 'client_document') return 'clients.view';
  return 'contracts.view';
}
