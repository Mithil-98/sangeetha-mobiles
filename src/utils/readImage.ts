// Reads a photo's pixels in the browser, shrunk to a small size. Nothing is
// uploaded: the file is decoded and drawn on a canvas on this device only.

/** Photos larger than this are refused (decoding them could freeze a phone). */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024

export class ImageReadError extends Error {
  readonly reason: 'not-image' | 'too-big' | 'unreadable'
  constructor(reason: 'not-image' | 'too-big' | 'unreadable') {
    super(reason)
    this.reason = reason
  }
}

async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file)
    } catch {
      // Fall back to an <img>, which some browsers decode more formats with.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return image
  } catch {
    throw new ImageReadError('unreadable')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The photo's pixels, at most `maxSide` pixels wide or tall. */
export async function readImagePixels(
  file: Blob,
  maxSide = 96,
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new ImageReadError('not-image')
  if (file.size > MAX_IMAGE_BYTES) throw new ImageReadError('too-big')
  const image = await decode(file)
  if (!image.width || !image.height) throw new ImageReadError('unreadable')
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new ImageReadError('unreadable')
  context.drawImage(image, 0, 0, width, height)
  if ('close' in image && typeof image.close === 'function') image.close()
  return { data: context.getImageData(0, 0, width, height).data, width, height }
}
