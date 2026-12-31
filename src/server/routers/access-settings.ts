import { ORPCError } from '@orpc/client';
import { z } from 'zod';

import {
  isValidDomain,
  normalizeDomain,
} from '@/features/access-settings/domains';
import {
  CONTRACT_GRACE_DAYS,
  zAccessSettings,
  zPublicAccessSettings,
} from '@/features/access-settings/schema';
import { Permission } from '@/features/auth/permissions';
import {
  ACCESS_SETTINGS_ID,
  getAccessSettings,
  isGithubLoginEnabled,
  reloadAccessSettings,
} from '@/server/access-settings';
import { protectedProcedure, publicProcedure } from '@/server/orpc';
import { hasPassword } from '@/server/passwords';
import { masDias, personasEnPlazo } from '@/server/plazo-acceso';
import { dia } from '@/server/roles-por-puesto';

const tags = ['access-settings'];

const permission: Permission = { systemConfig: ['update'] };

export default {
  // Public: the login pages and the manager show what they imply
  get: publicProcedure()
    .route({ method: 'GET', path: '/access-settings', tags })
    .output(zPublicAccessSettings())
    .handler(async () => ({
      ...(await getAccessSettings()),
      githubLogin: isGithubLoginEnabled,
    })),

  update: protectedProcedure({ permission })
    .route({ method: 'PUT', path: '/access-settings', tags })
    .input(
      zAccessSettings().extend({
        allowedDomains: z
          .array(
            z
              .string()
              .transform(normalizeDomain)
              .refine(isValidDomain, { error: 'Invalid domain' })
          )
          .max(50)
          .transform((domains) => [...new Set(domains)]),
      })
    )
    .output(zAccessSettings())
    .handler(async ({ context, input }) => {
      // Without email codes the only way in is a password: at least the
      // person saving this must have one, or nobody could get back in
      if (!input.emailCodeLogin) {
        if (!input.passwordLogin) {
          throw new ORPCError('BAD_REQUEST', {
            message: 'At least one sign-in method must stay on',
            data: { reason: 'noLoginMethod' },
          });
        }
        if (!(await hasPassword(context.user.id))) {
          throw new ORPCError('BAD_REQUEST', {
            message: 'Set your own password before turning off email codes',
            data: { reason: 'noOwnPassword' },
          });
        }
      }
      await context.db.$transaction(async (tx) => {
        const before = await tx.accessSettings.findUnique({
          where: { id: ACCESS_SETTINGS_ID },
          select: { contractGraceDays: true },
        });
        await tx.accessSettings.upsert({
          where: { id: ACCESS_SETTINGS_ID },
          create: { id: ACCESS_SETTINGS_ID, ...input },
          update: input,
        });
        // It gives access without a contract in force: who and when is kept
        const fromDays = before?.contractGraceDays ?? 0;
        if (fromDays !== input.contractGraceDays) {
          await tx.contractGraceChange.create({
            data: {
              fromDays,
              toDays: input.contractGraceDays,
              changedById: context.user.id,
            },
          });
        }
      });
      reloadAccessSettings();
      context.logger.info(
        {
          signupEnabled: input.signupEnabled,
          allowedDomains: input.allowedDomains,
          twoFactorRequired: input.twoFactorRequired,
          contractGraceDays: input.contractGraceDays,
          emailCodeLogin: input.emailCodeLogin,
          passwordLogin: input.passwordLogin,
        },
        'Access settings updated'
      );
      return await getAccessSettings();
    }),

  // What a number of days after the contract would mean today, before saving
  // it, and who changed it last
  contractGrace: protectedProcedure({ permission })
    .route({ method: 'GET', path: '/access-settings/contract-grace', tags })
    .input(
      z.object({
        days: z.coerce
          .number()
          .int()
          .min(CONTRACT_GRACE_DAYS.min)
          .max(CONTRACT_GRACE_DAYS.max),
      })
    )
    .output(
      z.object({
        people: z.number(),
        /** Last day with access of who ended their contract yesterday */
        example: z.object({ endedOn: z.string(), until: z.string() }),
        lastChange: z
          .object({
            fromDays: z.number(),
            toDays: z.number(),
            changedBy: z.string().nullable(),
            createdAt: z.date(),
          })
          .nullable(),
      })
    )
    .handler(async ({ context, input }) => {
      const today = dia();
      const yesterday = masDias(today, -1);
      const [people, last] = await Promise.all([
        personasEnPlazo(context.db, today, input.days),
        context.db.contractGraceChange.findFirst({
          orderBy: { createdAt: 'desc' },
          include: { changedBy: { select: { name: true } } },
        }),
      ]);
      return {
        people: people.length,
        example: {
          endedOn: yesterday.toISOString().slice(0, 10),
          until: masDias(yesterday, input.days).toISOString().slice(0, 10),
        },
        lastChange: last && {
          fromDays: last.fromDays,
          toDays: last.toDays,
          changedBy: last.changedBy?.name ?? null,
          createdAt: last.createdAt,
        },
      };
    }),
};
