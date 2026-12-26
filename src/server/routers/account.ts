import { ORPCError } from '@orpc/client';
import { z } from 'zod';

import { zPassword } from '@/features/access-settings/schema';
import { zFormFieldsOnboarding } from '@/features/auth/schema';
import {
  zFormFieldsOwnPersonalData,
  zPersonalData,
} from '@/features/personal-data/schema';
import { zUser } from '@/features/user/schema';
import { withoutDocument } from '@/server/identity-document';
import { dia } from '@/server/movilidad/consultas';
import { puestosEnFecha } from '@/server/movilidad/externo';
import { protectedProcedure } from '@/server/orpc';
import { hasPassword, setPassword, verifyPassword } from '@/server/passwords';
import { rolesPorPuesto } from '@/server/roles-por-puesto';

const tags = ['account'];

export default {
  submitOnboarding: protectedProcedure({
    permission: null,
  })
    .route({
      method: 'POST',
      path: '/account/submit-onboarding',
      tags,
    })
    .input(zFormFieldsOnboarding())
    .output(z.void())
    .handler(async ({ context, input }) => {
      context.logger.info('Update user');
      await context.db.user.update({
        where: { id: context.user.id },
        data: {
          ...input,
          verifiedAt: new Date(),
        },
      });
    }),

  updateInfo: protectedProcedure({
    permission: null,
  })
    .route({
      method: 'POST',
      path: '/account/info',
      tags,
    })
    .input(
      zUser().pick({
        name: true,
      })
    )
    .output(z.void())
    .handler(async ({ context, input }) => {
      context.logger.info('Update user');
      await context.db.user.update({
        where: { id: context.user.id },
        data: {
          name: input.name ?? '',
        },
      });
    }),

  // The post the person holds today and their roles in every system (the
  // assigned ones and those their post gives), shown under their name
  getPost: protectedProcedure({ permission: null })
    .route({ method: 'GET', path: '/account/post', tags })
    .input(z.object({}))
    .output(
      z.object({ position: z.string().nullable(), roles: z.array(z.string()) })
    )
    .handler(async ({ context }) => {
      const { id, email } = context.user;
      const [posts, assigned, byPost] = await Promise.all([
        puestosEnFecha(context.db, dia(), [email]),
        context.db.userRoleAssignment.findMany({
          where: { userId: id },
          select: { role: { select: { name: true } } },
        }),
        rolesPorPuesto(context.db, id),
      ]);
      const names = new Set([
        ...assigned.map(({ role }) => role.name),
        ...byPost.map((role) => role.name),
      ]);
      return {
        position: posts[0]?.position ?? null,
        roles: [...names].sort((a, b) => a.localeCompare(b, 'es')),
      };
    }),

  passwordStatus: protectedProcedure({ permission: null })
    .route({ method: 'GET', path: '/account/password', tags })
    .input(z.object({}))
    .output(z.object({ hasPassword: z.boolean() }))
    .handler(async ({ context }) => ({
      hasPassword: await hasPassword(context.user.id),
    })),

  // Creates or changes the own password. Changing it asks for the current
  // one; creating it does not (the person signed in with an email code).
  setPassword: protectedProcedure({ permission: null })
    .route({ method: 'POST', path: '/account/password', tags })
    .input(
      z.object({
        currentPassword: z.string().optional(),
        newPassword: zPassword(),
      })
    )
    .output(z.void())
    .handler(async ({ context, input }) => {
      if (
        (await hasPassword(context.user.id)) &&
        !(await verifyPassword(context.user.id, input.currentPassword ?? ''))
      ) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'The current password is not correct',
          data: { reason: 'wrongPassword' },
        });
      }
      await setPassword(context.user.id, input.newPassword);
      context.logger.info('Password set');
    }),

  updateImage: protectedProcedure({ permission: null })
    .route({ method: 'POST', path: '/account/image', tags })
    .input(
      z.object({
        image: z.string().nullable(),
        imageThumbnail: z.string().nullable(),
      })
    )
    .output(z.void())
    .handler(async ({ context, input }) => {
      context.logger.info('Update account image');
      await context.db.user.update({
        where: { id: context.user.id },
        data: { image: input.image, imageThumbnail: input.imageThumbnail },
      });
    }),

  getPersonalData: protectedProcedure({ permission: null })
    .route({ method: 'GET', path: '/account/personal-data', tags })
    .input(z.object({}))
    .output(zPersonalData().nullable())
    .handler(async ({ context }) => {
      return await context.db.personalData.findUnique({
        where: { userId: context.user.id },
      });
    }),

  upsertPersonalData: protectedProcedure({ permission: null })
    .route({ method: 'POST', path: '/account/personal-data', tags })
    .input(zFormFieldsOwnPersonalData())
    .output(zPersonalData())
    .handler(async ({ context, input }) => {
      context.logger.info('Upsert account personal data');
      // Never the document, not even HR's own: it is corrected on the
      // person's page
      const data = withoutDocument(
        input,
        await context.db.personalData.findUnique({
          where: { userId: context.user.id },
          select: { numeroDocumento: true },
        })
      );
      return await context.db.personalData.upsert({
        where: { userId: context.user.id },
        update: data,
        create: { userId: context.user.id, ...data },
      });
    }),
};
