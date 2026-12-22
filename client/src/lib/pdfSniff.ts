export function bufferLooksLikePdf(data: ArrayBuffer | Uint8Array): boolean {
  try {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
    return (
      bytes.length >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    )
  } catch {
    return false
  }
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

/** PDF.js may detach the buffer it reads; keep an independent copy for React state. */
export function cloneArrayBuffer(data: ArrayBuffer): ArrayBuffer {
  return data.slice(0)
}