/* eslint-disable sonarjs/no-clear-text-protocols -- MinIO and the dev server run on http locally */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cacheControlFor, serveFile } from '@/server/files';
import {
  mockGetSession,
  mockUserHasPermission,
} from '@/server/routers/test-utils';

const mockFetch = vi.fn();

vi.mock('@/server/s3', () => ({
  uploadClient: {
    buildBucketUrl: (bucket: string) => `http://minio/${bucket}`,
    s3: { fetch: (...args: unknown[]) => mockFetch(...args) },
  },
}));

vi.mock('@/env/server', () => ({
  envServer: { S3_BUCKET_NAME: 'default', LOGGER_LEVEL: 'error' },
}));

const UUID = '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const get = (key: string, headers: Record<string, string> = {}) =>
  serveFile(new Request(`http://app/files/${key}`, { headers }), key);

describe('cacheControlFor', () => {
  it('caches uuid names for good, public or private by who sees them', () => {
    expect(cacheControlFor(`users/${UUID}.png`)).toBe(
      'public, max-age=31536000, immutable'
    );
    expect(cacheControlFor(`books/${UUID}.png`)).toBe(
      'private, max-age=31536000, immutable'
    );
  });

  it('checks a fixed name again each time', () => {
    expect(cacheControlFor('system/logo.png')).toBe('public, no-cache');
  });
});

describe('serveFile', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    mockGetSession.mockReset();
    mockUserHasPermission.mockReset();
  });

  it('serves a profile image without a session', async () => {
    mockFetch.mockResolvedValue(
      new Response('png', {
        headers: { 'content-length': '3', etag: '"abc"' },
      })
    );
    const response = await get(`users/${UUID}.png`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('etag')).toBe('"abc"');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await response.text()).toBe('png');
    expect(mockFetch).toHaveBeenCalledWith(
      `http://minio/default/users/${UUID}.png`,
      expect.objectContaining({ method: 'GET' })
    );
    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it('answers 404 for keys it does not serve, without asking the store', async () => {
    for (const key of ['../etc/passwd', 'pieces/a.png', 'users/a/b.png']) {
      expect((await get(key)).status, key).toBe(404);
    }
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('answers 404 when the object is not in the store', async () => {
    mockFetch.mockResolvedValue(new Response('', { status: 404 }));
    expect((await get(`users/${UUID}.png`)).status).toBe(404);
  });

  it('passes the ETag check on to the store', async () => {
    mockFetch.mockResolvedValue(
      new Response(null, { status: 304, headers: { etag: '"abc"' } })
    );
    const response = await get('system/logo.png', { 'if-none-match': '"abc"' });
    expect(response.status).toBe(304);
    expect(mockFetch).toHaveBeenCalledWith(
      'http://minio/default/system/logo.png',
      expect.objectContaining({ headers: { 'if-none-match': '"abc"' } })
    );
  });

  it('serves a book cover only to who may read books', async () => {
    mockFetch.mockResolvedValue(new Response('jpg'));
    mockGetSession.mockResolvedValue(null);
    expect((await get(`books/${UUID}.jpg`)).status).toBe(404);

    mockGetSession.mockResolvedValue({ user: { id: 'u1' } });
    mockUserHasPermission.mockResolvedValue({ success: false });
    expect((await get(`books/${UUID}.jpg`)).status).toBe(404);
    expect(mockFetch).not.toHaveBeenCalled();

    mockUserHasPermission.mockResolvedValue({ success: true });
    const response = await get(`books/${UUID}.jpg`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
  });
});
