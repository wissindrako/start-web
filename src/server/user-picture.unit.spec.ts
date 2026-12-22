import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAX_PICTURE_BYTES, storePicture } from '@/server/user-picture';

const mockFetch = vi.fn();
vi.mock('@/server/s3', () => ({
  uploadClient: {
    buildBucketUrl: (bucket: string) => `http://minio/${bucket}`,
    s3: { fetch: (...args: unknown[]) => mockFetch(...args) },
  },
}));
vi.mock('@/env/server', () => ({
  envServer: { S3_BUCKET_NAME: 'nucleo', LOGGER_LEVEL: 'error' },
}));

const webp = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.alloc(4),
  Buffer.from('WEBPVP8 '),
]);

describe('storePicture', () => {
  beforeEach(() => {
    mockFetch.mockResolvedValue(new Response(null, { status: 200 }));
  });

  it('keeps an image under a new key, typed by its bytes', async () => {
    const key = await storePicture(webp.toString('base64'));
    expect(key).toMatch(/^users\/[0-9a-f-]{36}\.webp$/);
    expect(mockFetch).toHaveBeenCalledWith(
      `http://minio/nucleo/${key}`,
      expect.objectContaining({
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp' },
      })
    );
  });

  it('refuses what is not an image, or weighs too much', async () => {
    const svg = Buffer.from('<svg onload="alert(1)"/>').toString('base64');
    await expect(storePicture(svg)).resolves.toBeNull();
    const heavy = Buffer.concat([webp, Buffer.alloc(MAX_PICTURE_BYTES)]);
    await expect(storePicture(heavy.toString('base64'))).resolves.toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
