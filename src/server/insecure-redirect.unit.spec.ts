import { describe, expect, it } from 'vitest';

import { isInsecureRedirectAllowed } from '@/server/insecure-redirect';

const local = new URL('http://localhost:3010/api/auth/callback/nucleo-admin');
// eslint-disable-next-line sonarjs/no-clear-text-protocols
const network = new URL('http://192.168.1.50:3010/callback');

describe('isInsecureRedirectAllowed', () => {
  it('accepts nothing in production, whatever the variable says', () => {
    const env = { isProduction: true, allowNetwork: true };
    expect(isInsecureRedirectAllowed(local, env)).toBe(false);
    expect(isInsecureRedirectAllowed(network, env)).toBe(false);
  });

  it('accepts only this PC in development', () => {
    const env = { isProduction: false, allowNetwork: false };
    expect(isInsecureRedirectAllowed(local, env)).toBe(true);
    expect(isInsecureRedirectAllowed(network, env)).toBe(false);
  });

  it('accepts the local network while it is open for development', () => {
    const env = { isProduction: false, allowNetwork: true };
    expect(isInsecureRedirectAllowed(network, env)).toBe(true);
  });

  it('does not take for this PC a host that starts like it', () => {
    const env = { isProduction: false, allowNetwork: false };
    const other = new URL('http://localhost.example.com/callback');
    expect(isInsecureRedirectAllowed(other, env)).toBe(false);
  });
});
