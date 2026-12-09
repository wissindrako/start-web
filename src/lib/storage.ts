import { envClient } from '@/env/client';

/**
 * File storage (S3 / MinIO) is optional: without it (VITE_S3_ENABLED, and
 * the S3_* settings on the server) the upload controls are hidden and
 * avatars, logos and covers show their fallback.
 *
 * VITE_S3_BUCKET_PUBLIC_URL is obsolete: files are no longer read from the
 * bucket by the browser. It only switches storage on when VITE_S3_ENABLED is
 * not set, so an .env written before the change keeps working.
 */
export const isStorageEnabled =
  envClient.VITE_S3_ENABLED ?? !!envClient.VITE_S3_BUCKET_PUBLIC_URL;

// Files are stored in the bucket under a key (`users/<uuid>.png`) and the
// database keeps only that key; this server serves them at /files/<key>
// (src/routes/files.$.ts). Never the bucket's own URL: its host changes
// between localhost, the local network and a tunnel.

/** First segment of the keys this system writes (src/server/upload/*) */
export const STORAGE_PREFIXES = ['users', 'system', 'books'] as const;
export type StoragePrefix = (typeof STORAGE_PREFIXES)[number];

/** Path of the route that serves the files */
export const FILES_PATH = '/files';

const SERVED_KEY = new RegExp(
  `^(${STORAGE_PREFIXES.join('|')})/[A-Za-z0-9][A-Za-z0-9._-]*$`
);

/**
 * Whether a key may be served by /files: one of this system's prefixes and
 * a plain file name below it (no `..`, no other folders, no backslashes)
 */
export const isServedKey = (key: string): boolean =>
  SERVED_KEY.test(key) && !key.includes('..');

/** The prefix of a served key, or null when it may not be served */
export const keyPrefix = (key: string): StoragePrefix | null =>
  isServedKey(key) ? (key.split('/')[0] as StoragePrefix) : null;

/** An absolute URL (another site's image) or one the browser made */
const isUrl = (value: string) =>
  /^(https?:)?\/\//i.test(value) || /^(data|blob):/i.test(value);

/**
 * What to put in `src` for a stored image: `/files/<key>` for a key, and an
 * absolute URL (e.g. a profile image of an outside provider) untouched
 */
export function fileUrl(keyOrUrl: string): string;
export function fileUrl(
  keyOrUrl: string | null | undefined
): string | undefined;
export function fileUrl(keyOrUrl: string | null | undefined) {
  if (!keyOrUrl) return undefined;
  if (isUrl(keyOrUrl) || keyOrUrl.startsWith('/')) return keyOrUrl;
  return `${FILES_PATH}/${keyOrUrl.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * The same as an absolute URL of this server, for whom reads it elsewhere
 * (other systems through OpenID Connect's `picture` claim)
 */
export const absoluteFileUrl = (
  keyOrUrl: string | null | undefined,
  baseUrl: string
) => {
  const url = fileUrl(keyOrUrl);
  if (!url || !url.startsWith('/') || url.startsWith('//')) return url;
  let base = baseUrl;
  while (base.endsWith('/')) base = base.slice(0, -1);
  return `${base}${url}`;
};

/**
 * The key of a stored file from the URL saved before files were served by
 * this server (`http(s)://<any host>/<bucket>/<key>`), whatever the host
 * (127.0.0.1, localhost, the local network IP). Null when the URL is not
 * one of this bucket's files: another site's image is kept as it is
 */
export const storageKeyFromUrl = (
  value: string,
  bucket: string
): string | null => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.search || url.hash) return null;
  const prefix = `/${bucket}/`;
  if (!url.pathname.startsWith(prefix)) return null;
  let key: string;
  try {
    key = decodeURIComponent(url.pathname.slice(prefix.length));
  } catch {
    return null;
  }
  return isServedKey(key) ? key : null;
};
