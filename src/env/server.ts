/* eslint-disable no-process-env */
import { createEnv } from '@t3-oss/env-core';
import { z } from 'zod';

const isProd = process.env.NODE_ENV
  ? process.env.NODE_ENV === 'production'
  : import.meta.env?.PROD;

export const envServer = createEnv({
  server: {
    DATABASE_URL: z.url(),
    AUTH_SECRET: z.string(),
    AUTH_SESSION_EXPIRATION_IN_SECONDS: z.coerce
      .number()
      .int()
      .prefault(2592000), // 30 days by default
    AUTH_SESSION_UPDATE_AGE_IN_SECONDS: z.coerce.number().int().prefault(86400), // 1 day by default
    // OAuth access tokens carry the user's permissions: a short lifetime
    // makes permission changes reach systems that read them from the token
    AUTH_OAUTH_ACCESS_TOKEN_EXPIRATION_IN_SECONDS: z.coerce
      .number()
      .int()
      .prefault(900), // 15 minutes by default
    AUTH_TRUSTED_ORIGINS: z
      .string()
      .optional()
      .transform((stringValue) => stringValue?.split(',').map((v) => v.trim())),

    // Pilot without mail delivery: every login code is this one (six digits,
    // kept secret in the .env), without the demo mode, which blocks every
    // change. Never on a real installation
    AUTH_EMAIL_OTP_FIXED: z
      .string()
      .regex(/^\d{6}$/, 'Six digits')
      .optional(),
    // Its own code for the administrators of that pilot (comma-separated
    // emails), so the shared one does not open their accounts
    AUTH_EMAIL_OTP_FIXED_ADMIN: z
      .string()
      .regex(/^\d{6}$/, 'Six digits')
      .optional(),
    AUTH_EMAIL_OTP_FIXED_ADMIN_EMAILS: z
      .string()
      .optional()
      .transform(
        (value) =>
          value
            ?.split(',')
            .map((email) => email.trim().toLowerCase())
            .filter(Boolean) ?? []
      ),

    // Development only, set by SIGECOM's `pnpm red`: systems on the local
    // network may sign in over plain http (src/server/insecure-redirect.ts)
    OAUTH_DEV_ALLOW_HTTP: z
      .enum(['true', 'false'])
      .prefault('false')
      .transform((value) => value === 'true'),

    // Name shown in authenticator apps next to the user's email
    AUTH_TWO_FACTOR_ISSUER: z.string().prefault('Nucleo'),

    GITHUB_CLIENT_ID: zOptionalWithReplaceMe(),
    GITHUB_CLIENT_SECRET: zOptionalWithReplaceMe(),

    // Defaults for the mail settings, which can also be set from the manager
    EMAIL_SERVER: z.url().optional(),
    EMAIL_FROM: z.string().optional(),

    LOGGER_LEVEL: z
      .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
      .prefault(isProd ? 'error' : 'info'),
    LOGGER_PRETTY: z
      .enum(['true', 'false'])
      .prefault(isProd ? 'false' : 'true')
      .transform((value) => value === 'true'),
    // File storage (S3 / MinIO) is optional: without it there are no uploads
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_BUCKET_NAME: z.string().default('nucleo'),
    S3_REGION: z.string().default('auto'),
    S3_HOST: z.string().optional(),
    S3_SECURE: z.stringbool().default(true),
    S3_FORCE_PATH_STYLE: z.stringbool().default(false),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});

function zOptionalWithReplaceMe() {
  return z
    .string()
    .optional()
    .refine(
      (value) =>
        // Check in prodution if the value is not REPLACE ME
        !isProd || value !== 'REPLACE ME',
      {
        error: 'Update the value "REPLACE ME" or remove the variable',
      }
    )
    .transform((value) => (value === 'REPLACE ME' ? undefined : value));
}
