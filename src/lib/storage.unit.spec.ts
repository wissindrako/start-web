/* eslint-disable sonarjs/no-clear-text-protocols -- MinIO and the dev server run on http locally */
import { describe, expect, it } from 'vitest';

import {
  absoluteFileUrl,
  fileUrl,
  isServedKey,
  keyPrefix,
  storageKeyFromUrl,
} from '@/lib/storage';

const UUID = '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe('fileUrl', () => {
  it('serves a key at /files', () => {
    expect(fileUrl(`users/${UUID}.png`)).toBe(`/files/users/${UUID}.png`);
    expect(fileUrl('system/logo.png')).toBe('/files/system/logo.png');
  });

  it('encodes each segment but keeps the slashes', () => {
    expect(fileUrl('books/a b#.png')).toBe('/files/books/a%20b%23.png');
  });

  it('leaves absolute and browser URLs untouched', () => {
    const external = 'https://lh3.googleusercontent.com/a/photo=s96-c';
    expect(fileUrl(external)).toBe(external);
    expect(fileUrl('http://127.0.0.1:9010/default/users/x.png')).toBe(
      'http://127.0.0.1:9010/default/users/x.png'
    );
    expect(fileUrl('blob:http://localhost/123')).toBe(
      'blob:http://localhost/123'
    );
    expect(fileUrl('data:image/png;base64,AAAA')).toBe(
      'data:image/png;base64,AAAA'
    );
    expect(fileUrl('/files/users/x.png')).toBe('/files/users/x.png');
  });

  it('gives nothing for nothing', () => {
    expect(fileUrl(null)).toBeUndefined();
    expect(fileUrl(undefined)).toBeUndefined();
    expect(fileUrl('')).toBeUndefined();
  });
});

describe('absoluteFileUrl', () => {
  it('prefixes a key with the base URL', () => {
    expect(
      absoluteFileUrl(`users/${UUID}.png`, 'http://192.168.1.5:3004/')
    ).toBe(`http://192.168.1.5:3004/files/users/${UUID}.png`);
  });

  it('keeps an external URL and nothing as they are', () => {
    expect(absoluteFileUrl('https://example.com/a.png', 'http://x')).toBe(
      'https://example.com/a.png'
    );
    expect(absoluteFileUrl(null, 'http://x')).toBeUndefined();
  });
});

describe('isServedKey', () => {
  it('accepts a file name under one of the prefixes', () => {
    expect(isServedKey(`users/${UUID}.png`)).toBe(true);
    expect(isServedKey(`system/${UUID}.webp`)).toBe(true);
    expect(isServedKey('system/logo.jpg')).toBe(true);
    expect(isServedKey(`books/${UUID}.jpeg`)).toBe(true);
    expect(keyPrefix(`books/${UUID}.jpeg`)).toBe('books');
  });

  it('rejects other prefixes, folders and path tricks', () => {
    for (const key of [
      '',
      'users',
      'users/',
      'pieces/a.png',
      `other/${UUID}.png`,
      '../users/a.png',
      'users/../system/a.png',
      'users/..png',
      'users/a..png',
      'users/sub/a.png',
      'users/.hidden',
      '/users/a.png',
      'users\\a.png',
      'users/a%2F.png',
      'users/a png',
      'Users/a.png',
    ]) {
      expect(isServedKey(key), key).toBe(false);
      expect(keyPrefix(key), key).toBeNull();
    }
  });
});

describe('storageKeyFromUrl', () => {
  const key = `users/${UUID}.png`;

  it('takes the key whatever the host of the bucket', () => {
    for (const host of [
      'http://127.0.0.1:9010',
      'http://localhost:9010',
      'http://192.168.114.54:9010',
      'https://files.example.org',
    ]) {
      expect(storageKeyFromUrl(`${host}/default/${key}`, 'default')).toBe(key);
    }
    expect(
      storageKeyFromUrl(
        'http://127.0.0.1:9010/default/system/logo.png',
        'default'
      )
    ).toBe('system/logo.png');
  });

  it('leaves alone what is not a file of this bucket', () => {
    for (const value of [
      key,
      `http://127.0.0.1:9010/pautas/${key}`,
      `http://127.0.0.1:9010/default/pieces/${UUID}.png`,
      `http://127.0.0.1:9010/default/users/sub/${UUID}.png`,
      `http://127.0.0.1:9010/default/${key}?X-Amz-Signature=abc`,
      'https://lh3.googleusercontent.com/a/photo=s96-c',
      `ftp://127.0.0.1/default/${key}`,
      'not a url',
    ]) {
      expect(storageKeyFromUrl(value, 'default'), value).toBeNull();
    }
  });
});
