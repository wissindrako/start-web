import { envServer } from '@/env/server';
import { uploadClient } from '@/server/s3';

/** What a resized profile image may weigh (400 px square: tens of KB) */
export const MAX_PICTURE_BYTES = 1024 * 1024;

/** The kind of image by its first bytes, whatever the sender says */
export const pictureType = (bytes: Buffer) => {
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) {
    return { extension: 'png', contentType: 'image/png' };
  }
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return { extension: 'jpg', contentType: 'image/jpeg' };
  }
  if (
    bytes.toString('latin1', 0, 4) === 'RIFF' &&
    bytes.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return { extension: 'webp', contentType: 'image/webp' };
  }
  return null;
};

/** Keeps a profile image in the file store and gives its key; null: not one */
export const storePicture = async (base64: string) => {
  const bytes = Buffer.from(base64, 'base64');
  const type = pictureType(bytes);
  if (!type || bytes.length > MAX_PICTURE_BYTES) return null;
  if (!uploadClient) throw new Error('File storage is not configured');
  const key = `users/${crypto.randomUUID()}.${type.extension}`;
  const stored = await uploadClient.s3.fetch(
    `${uploadClient.buildBucketUrl(envServer.S3_BUCKET_NAME)}/${key}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': type.contentType },
      body: new Uint8Array(bytes),
    }
  );
  if (!stored.ok) throw new Error(`File store answered ${stored.status}`);
  return key;
};
