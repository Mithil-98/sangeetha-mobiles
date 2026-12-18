import { getPlaceholderArt } from '../config/placeholderArt'

/** Page address of a product: accessories live under /accessories, phones under /smartphones. */
export function productPath(slug: string): string {
  return `${getPlaceholderArt(slug).kind ? '/accessories' : '/smartphones'}/${slug}`
}
