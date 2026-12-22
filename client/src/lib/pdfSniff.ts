export function bufferLooksLikePdf(data: ArrayBuffer | Uint8Array): boolean {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  )
}

export function isPdfContent(
  data: ArrayBuffer,
  contentType: string,
  fileName: string,
): boolean {
  if (bufferLooksLikePdf(data)) return true
  if (contentType === 'application/pdf') return true
  return fileName.toLowerCase().endsWith('.pdf')
}