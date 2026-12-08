import { t } from 'i18next';
import { z } from 'zod';

import { zu } from '@/lib/zod/zod-utils';

import { zRole } from '@/features/auth/permissions';

export type User = z.infer<ReturnType<typeof zUser>>;
export const zUser = () =>
  z.object({
    id: z.string(),
    name: zu.fieldText.nullish(),
    email: zu.fieldText.required().pipe(
      z.email({
        error: (issue) =>
          issue.input
            ? t('user:common.email.invalid')
            : t('user:common.email.required'),
      })
    ),
    emailVerified: z.boolean(),
    role: zRole().nullish(),
    image: z.string().nullish(),
    imageThumbnail: z.string().nullish(),
    createdAt: z.date(),
    updatedAt: z.date(),
    verifiedAt: z.date().nullish(),
    banned: z.boolean().nullish(),
    banReason: z.string().nullish(),
    banExpires: z.date().nullish(),
    twoFactorEnabled: z.boolean().nullish(),
    personalData: z
      .object({
        nombre: z.string().nullish(),
        primerApellido: z.string().nullish(),
        segundoApellido: z.string().nullish(),
        numeroDocumento: z.string().nullish(),
      })
      .nullish(),
    roles: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
  });

/** Columns the users list can be sorted by (in the server) */
export const userSortKeys = ['name', 'email', 'document', 'verified'] as const;
export type UserSortKey = (typeof userSortKeys)[number];

export type Session = z.infer<ReturnType<typeof zSession>>;
export const zSession = () =>
  z.object({
    id: z.string(),
    token: z.string(),
    createdAt: z.date(),
    updatedAt: z.date(),
    expiresAt: z.date(),
    userAgent: z.string().nullish(),
    ipAddress: z.string().nullish(),
  });

export type FormFieldsUser = z.infer<ReturnType<typeof zFormFieldsUser>>;
export const zFormFieldsUser = () =>
  zUser().pick({
    name: true,
    email: true,
  });
