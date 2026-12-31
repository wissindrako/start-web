const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Which plain-http return addresses of external systems are accepted, for
 * Better Auth's `allowInsecureRedirectUri` (https ones never get here).
 * None in production. In development, this PC, and the local network only
 * while SIGECOM's `pnpm red` is on, which starts the server with
 * OAUTH_DEV_ALLOW_HTTP: never set it in a deployed `.env`.
 */
export const isInsecureRedirectAllowed = (
  url: URL,
  env: { isProduction: boolean; allowNetwork: boolean }
) =>
  !env.isProduction &&
  (LOOPBACK_HOSTS.includes(url.hostname) || env.allowNetwork);
