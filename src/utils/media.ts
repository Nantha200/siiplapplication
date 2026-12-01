import { ENV } from '../config/env';

type Options = {
  /**
   * PropertyDetails.jsx rewrites "/api/uploads/x" to "/uploads/x" for buy
   * listings (files are served from the server root). Rent/lease and project
   * media are not rewritten on the website. Default false; pass true for buy.
   */
  stripApiFromUploads?: boolean;
};

const LOCAL_HOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?/i;

/**
 * Turns a backend media value (relative path, absolute URL, or a leaked
 * localhost URL) into an absolute URL on the configured API origin.
 * Combines the behaviour of the website's getMediaUrl helpers.
 */
export function resolveMediaUrl(raw: unknown, opts: Options = {}): string {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (!value) return '';

  if (/^(file|content|data|blob):/i.test(value)) return value;
  if (LOCAL_HOST_RE.test(value)) value = value.replace(LOCAL_HOST_RE, '');
  else if (/^http:\/\//i.test(value)) return value.replace(/^http:\/\//i, 'https://');
  else if (/^https:\/\//i.test(value)) return value;

  if (opts.stripApiFromUploads) {
    if (value.startsWith('/api/uploads/')) value = value.replace(/^\/api/, '');
    else if (value.startsWith('api/uploads/')) value = value.replace(/^api/, '');
  }
  if (!value.startsWith('/')) value = `/${value}`;
  return `${ENV.API_ORIGIN}${value}`;
}

const VIDEO_RE = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;
export const isVideoUrl = (url: string): boolean => VIDEO_RE.test(url);

export function isVideoMedia(media: Record<string, unknown> | null | undefined): boolean {
  if (!media) return false;
  const mediaType = [media.mediaType, media.type, media.fileType, media.contentType]
    .find(value => typeof value === 'string' && value.trim()) as string | undefined;
  if (mediaType && /video/i.test(mediaType)) return true;
  const uri = [media.fileUrl, media.mediaUrl, media.url, media.path, media.filePath]
    .find(value => typeof value === 'string' && value.trim()) as string | undefined;
  return !!uri && isVideoUrl(uri);
}

export function getCoverImageMedia<T extends Record<string, unknown>>(
  media?: readonly T[],
): T | undefined {
  if (!media?.length) return undefined;
  return (
    media.find(item => item.isPrimary === true && !isVideoMedia(item)) ??
    media.find(item => !isVideoMedia(item)) ??
    media.find(item => item.isPrimary === true) ??
    media[0]
  );
}

export const CURATED_PROPERTY_PHOTOS = [
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=500&auto=format&fit=crop&q=75',
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=500&auto=format&fit=crop&q=75',
  'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=500&auto=format&fit=crop&q=75',
  'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=500&auto=format&fit=crop&q=75',
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=500&auto=format&fit=crop&q=75',
];

export function getDeterministicPropertyPhoto(id: unknown, index = 0): string {
  const numericId = Number(id);
  const offset = Number.isFinite(numericId) && numericId > 0 ? numericId : Math.max(0, index);
  return CURATED_PROPERTY_PHOTOS[Math.abs(Math.floor(offset)) % CURATED_PROPERTY_PHOTOS.length];
}
