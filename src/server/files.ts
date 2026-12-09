import { keyPrefix, type StoragePrefix } from '@/lib/storage';

import { envServer } from '@/env/server';
import { auth } from '@/server/auth';
import { logger } from '@/server/logger';
import { uploadClient } from '@/server/s3';

// Serves the stored files (avatars, the system logo, book covers) at
// /files/<key>, reading them from the bucket with this server's credentials:
// the browser never needs to reach MinIO to show them (src/lib/storage.ts)

const UUID_NAME =
  /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]+$/i;

/**
 * Who may see each kind of file. Profile images and the logo are public:
 * the logo shows on the login page before signing in, and other systems
 * show the profile image they get through OpenID Connect (`picture`) from
 * their own pages, where the browser carries no session of this server.
 * Book covers are seen like the books: signed in with `book: read`.
 */
export const FILE_ACCESS: Record<StoragePrefix, 'public' | 'book:read'> = {
  users: 'public',
  system: 'public',
  books: 'book:read',
};

/**
 * Keys with a random uuid as their name never change their bytes (a new
 * upload is a new key), so they can be cached for good. Any other key (an
 * older fixed `system/logo.png`) is checked again each time, by its ETag
 */
export const cacheControlFor = (key: string) => {
  const prefix = keyPrefix(key);
  const scope =
    prefix && FILE_ACCESS[prefix] === 'public' ? 'public' : 'private';
  return UUID_NAME.test(key)
    ? `${scope}, max-age=31536000, immutable`
    : `${scope}, no-cache`;
};

const TYPE_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const objectUrl = (key: string) =>
  `${uploadClient!.buildBucketUrl(envServer.S3_BUCKET_NAME)}/${key
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;

const canSee = async (request: Request, prefix: StoragePrefix) => {
  if (FILE_ACCESS[prefix] === 'public') return true;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return false;
  const result = await auth.api.userHasPermission({
    body: { userId: session.user.id, permissions: { book: ['read'] } },
  });
  return result.success;
};

export const serveFile = async (request: Request, key: string) => {
  const prefix = keyPrefix(key);
  if (!uploadClient || !prefix) {
    return new Response('Not Found', { status: 404 });
  }
  if (!(await canSee(request, prefix))) {
    // As if it were not there: who cannot see it does not learn it exists
    return new Response('Not Found', { status: 404 });
  }

  const ifNoneMatch = request.headers.get('if-none-match');
  let stored: Response;
  try {
    stored = await uploadClient.s3.fetch(objectUrl(key), {
      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: ifNoneMatch ? { 'if-none-match': ifNoneMatch } : {},
    });
  } catch (error) {
    logger.error(error, `Could not read stored file ${key}`);
    return new Response('File not available', { status: 502 });
  }

  const etag = stored.headers.get('etag');
  const headers: Record<string, string> = {
    'Cache-Control': cacheControlFor(key),
    'X-Content-Type-Options': 'nosniff',
    // Nothing it carries runs, even if it were not an image
    'Content-Security-Policy': "default-src 'none'; sandbox",
    ...(etag ? { ETag: etag } : {}),
  };
  if (stored.status === 304) {
    return new Response(null, { status: 304, headers });
  }
  if (stored.status === 404) {
    return new Response('Not Found', { status: 404 });
  }
  if (!stored.ok) {
    logger.error(`File store answered ${stored.status} for ${key}`);
    return new Response('File not available', { status: 502 });
  }

  const extension = key.split('.').at(-1)?.toLowerCase() ?? '';
  const length = stored.headers.get('content-length');
  const lastModified = stored.headers.get('last-modified');
  headers['Content-Type'] =
    TYPE_BY_EXTENSION[extension] ??
    stored.headers.get('content-type') ??
    'application/octet-stream';
  if (length) headers['Content-Length'] = length;
  if (lastModified) headers['Last-Modified'] = lastModified;
  return new Response(request.method === 'HEAD' ? null : stored.body, {
    status: 200,
    headers,
  });
};
