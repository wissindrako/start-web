import { ORPCError } from '@orpc/client';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { z } from 'zod';

import { pageArgs, zPage, zPageInput, zSortInput } from '@/lib/pagination';

import { zPassword } from '@/features/access-settings/schema';
import { zRole } from '@/features/role/schema';
import { userSortKeys, zSession, zUser } from '@/features/user/schema';
import { assertEmailDomainAllowed } from '@/server/access-settings';
import { auth } from '@/server/auth';
import { Prisma } from '@/server/db/generated/client';
import { protectedProcedure } from '@/server/orpc';
import { hasPassword, setPassword } from '@/server/passwords';
import { assertRequesterHolds } from '@/server/permissions';

const tags = ['users'];

/** Search (name, email, personal data) and role filter shared by the lists */
const usersWhere = (input: { searchTerm?: string; roleId?: string }) =>
  ({
    AND: [
      input.roleId ? { roles: { some: { roleId: input.roleId } } } : {},
      {
        OR: [
          {
            name: {
              contains: input.searchTerm,
              mode: 'insensitive' as const,
            },
          },
          {
            email: {
              contains: input.searchTerm,
              mode: 'insensitive' as const,
            },
          },
          {
            personalData: {
              OR: [
                {
                  nombre: {
                    contains: input.searchTerm,
                    mode: 'insensitive' as const,
                  },
                },
                {
                  primerApellido: {
                    contains: input.searchTerm,
                    mode: 'insensitive' as const,
                  },
                },
                {
                  segundoApellido: {
                    contains: input.searchTerm,
                    mode: 'insensitive' as const,
                  },
                },
                {
                  numeroDocumento: {
                    contains: input.searchTerm,
                    mode: 'insensitive' as const,
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  }) satisfies Prisma.UserWhereInput;

export default {
  getAll: protectedProcedure({
    permission: {
      user: ['list'],
    },
  })
    .route({
      method: 'GET',
      path: '/users',
      tags,
    })
    .input(
      z
        .object({
          cursor: z.string().optional(),
          limit: z.coerce.number().int().min(1).max(100).prefault(20),
          searchTerm: z.string().trim().optional().prefault(''),
          roleId: z.string().optional(),
        })
        .prefault({})
    )
    .output(
      z.object({
        items: z.array(zUser()),
        nextCursor: z.string().optional(),
        total: z.number(),
      })
    )
    .handler(async ({ context, input }) => {
      const where = usersWhere(input);

      context.logger.info('Getting users from database');
      const [total, items] = await Promise.all([
        context.db.user.count({
          where,
        }),
        context.db.user.findMany({
          // Get an extra item at the end which we'll use as next cursor
          take: input.limit + 1,
          cursor: input.cursor ? { id: input.cursor } : undefined,
          orderBy: {
            name: 'asc',
          },
          where,
          include: {
            personalData: {
              select: {
                nombre: true,
                primerApellido: true,
                segundoApellido: true,
                numeroDocumento: true,
              },
            },
            roles: {
              select: {
                role: { select: { id: true, name: true } },
              },
            },
          },
        }),
      ]);

      let nextCursor: typeof input.cursor | undefined = undefined;
      if (items.length > input.limit) {
        const nextItem = items.pop();
        nextCursor = nextItem?.id;
      }

      return {
        items: items.map((item) => ({
          ...item,
          roles: item.roles.map((r) => r.role),
        })),
        nextCursor,
        total,
      };
    }),

  /**
   * Users a numbered page at a time (the users screen): same search and role
   * filter as `getAll`, sorted by one column in the server
   */
  getPage: protectedProcedure({
    permission: {
      user: ['list'],
    },
  })
    .route({
      method: 'GET',
      path: '/users/page',
      tags,
    })
    .input(
      zPageInput()
        .extend(zSortInput(userSortKeys).shape)
        .extend({
          searchTerm: z.string().trim().optional().prefault(''),
          roleId: z.string().optional(),
        })
        .prefault({})
    )
    .output(zPage(zUser()))
    .handler(async ({ context, input }) => {
      const where = usersWhere(input);
      const direction = input.sortDesc ? 'desc' : 'asc';
      const sortOrder = {
        name: { name: direction },
        email: { email: direction },
        document: { personalData: { numeroDocumento: direction } },
        verified: { verifiedAt: direction },
      } as const satisfies Record<
        (typeof userSortKeys)[number],
        Prisma.UserOrderByWithRelationInput
      >;

      context.logger.info('Getting a page of users from database');
      const [total, items] = await Promise.all([
        context.db.user.count({ where }),
        context.db.user.findMany({
          where,
          // Stable: the name and the id break ties, so pages never repeat a row
          orderBy: [
            ...(input.sortBy ? [sortOrder[input.sortBy]] : []),
            { name: 'asc' },
            { id: 'asc' },
          ],
          include: {
            personalData: {
              select: {
                nombre: true,
                primerApellido: true,
                segundoApellido: true,
                numeroDocumento: true,
              },
            },
            roles: {
              select: {
                role: { select: { id: true, name: true } },
              },
            },
          },
          ...pageArgs(input),
        }),
      ]);

      return {
        items: items.map((item) => ({
          ...item,
          roles: item.roles.map((r) => r.role),
        })),
        total,
        page: input.page,
        pageSize: input.pageSize,
      };
    }),

  getById: protectedProcedure({
    permission: {
      user: ['list'],
    },
  })
    .route({
      method: 'GET',
      path: '/users/{id}',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
      })
    )
    .output(zUser())
    .handler(async ({ context, input }) => {
      context.logger.info('Getting user');
      const user = await context.db.user.findUnique({
        where: { id: input.id },
      });

      if (!user) {
        context.logger.warn('Unable to find user with the provided input');
        throw new ORPCError('NOT_FOUND');
      }

      return user;
    }),

  updateById: protectedProcedure({
    permission: {
      user: ['update'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}',
      tags,
    })
    .input(
      zUser().pick({
        id: true,
        name: true,
        email: true,
      })
    )
    .output(zUser())
    .handler(async ({ context, input }) => {
      context.logger.info('Getting current user email');
      const currentUser = await context.db.user.findUnique({
        where: { id: input.id },
        select: { email: true },
      });

      if (!currentUser) {
        context.logger.warn('Unable to find user with the provided input');
        throw new ORPCError('NOT_FOUND');
      }

      if (currentUser.email !== input.email) {
        await assertEmailDomainAllowed(input.email);
      }

      context.logger.info('Update user');
      return await context.db.user.update({
        where: { id: input.id },
        data: {
          name: input.name ?? '',
          email: input.email,
          // Set email as verified if admin changed the email
          emailVerified: currentUser.email !== input.email ? true : undefined,
        },
      });
    }),

  create: protectedProcedure({
    permission: {
      user: ['create'],
    },
  })
    .route({
      method: 'POST',
      path: '/users',
      tags,
    })
    .input(
      zUser().pick({
        name: true,
        email: true,
        role: true,
      })
    )
    .output(zUser())
    .handler(async ({ context, input }) => {
      context.logger.info('Create user');

      // The static admin role unlocks Better Auth's admin API (ban,
      // impersonate, set role...): only admins can hand it out
      if (input.role === 'admin' && context.user.role !== 'admin') {
        throw new ORPCError('FORBIDDEN', {
          message: 'Only admins can create admin users',
        });
      }

      await assertEmailDomainAllowed(input.email);

      return await context.db.user.create({
        data: {
          email: input.email,
          emailVerified: true,
          name: input.name ?? '',
          role: input.role ?? 'user',
        },
      });
    }),

  deleteById: protectedProcedure({
    permission: {
      user: ['delete'],
    },
  })
    .route({
      method: 'DELETE',
      path: '/users/{id}',
      tags,
    })
    .input(
      zUser().pick({
        id: true,
      })
    )
    .output(z.void())
    .handler(async ({ context, input }) => {
      if (context.user.id === input.id) {
        context.logger.warn('Prevent to delete the current connected user');
        throw new ORPCError('BAD_REQUEST', {
          message: 'You cannot delete yourself',
        });
      }

      context.logger.info('Delete user');
      const response = await auth.api.removeUser({
        body: {
          userId: input.id,
        },
        headers: getRequestHeaders(),
      });

      if (!response.success) {
        context.logger.error('Failed to delete the user');
        throw new ORPCError('INTERNAL_SERVER_ERROR');
      }
    }),

  getUserSessions: protectedProcedure({
    permission: {
      session: ['list'],
    },
  })
    .route({
      method: 'GET',
      path: '/users/{userId}/sessions',
      tags,
    })
    .input(
      z.object({
        userId: z.string(),
        cursor: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(100).prefault(20),
      })
    )
    .output(
      z.object({
        items: z.array(zSession()),
        nextCursor: z.string().optional(),
        total: z.number(),
      })
    )
    .handler(async ({ context, input }) => {
      const where = {
        userId: input.userId,
      } satisfies Prisma.SessionWhereInput;

      context.logger.info('Getting user sessions from database');
      const [total, items] = await Promise.all([
        context.db.session.count({
          where,
        }),
        context.db.session.findMany({
          // Get an extra item at the end which we'll use as next cursor
          take: input.limit + 1,
          cursor: input.cursor ? { id: input.cursor } : undefined,
          orderBy: {
            createdAt: 'desc',
          },
          where,
        }),
      ]);

      let nextCursor: typeof input.cursor | undefined = undefined;
      if (items.length > input.limit) {
        const nextItem = items.pop();
        nextCursor = nextItem?.id;
      }

      return {
        items,
        nextCursor,
        total,
      };
    }),

  revokeUserSessions: protectedProcedure({
    permission: {
      session: ['revoke'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}/sessions/revoke',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
      })
    )
    .output(z.void())
    .handler(async ({ context, input }) => {
      context.logger.info('Revoke all user sessions except current');
      await context.db.session.deleteMany({
        where: {
          userId: input.id,
          token: { not: context.session.token },
        },
      });
    }),

  revokeUserSession: protectedProcedure({
    permission: {
      session: ['revoke'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}/sessions/{sessionToken}/revoke',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
        sessionToken: z.string(),
      })
    )
    .output(z.void())
    .handler(async ({ context, input }) => {
      if (context.session.token === input.sessionToken) {
        context.logger.warn(
          'Prevent to revoke the current connected user session'
        );
        throw new ORPCError('BAD_REQUEST', {
          message: 'You cannot revoke your current session',
        });
      }

      context.logger.info('Revoke user session');
      await context.db.session.delete({
        where: { token: input.sessionToken, userId: input.id },
      });
    }),
  updateImage: protectedProcedure({
    permission: {
      user: ['update'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}/image',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
        image: z.string().nullable(),
        imageThumbnail: z.string().nullable(),
      })
    )
    .output(zUser())
    .handler(async ({ context, input }) => {
      const user = await context.db.user.findUnique({
        where: { id: input.id },
      });
      if (!user) throw new ORPCError('NOT_FOUND');

      context.logger.info('Update user image');
      return await context.db.user.update({
        where: { id: input.id },
        data: {
          image: input.image,
          imageThumbnail: input.imageThumbnail,
        },
      });
    }),

  setVerified: protectedProcedure({
    permission: {
      user: ['update'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}/set-verified',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
        verified: z.boolean(),
      })
    )
    .output(zUser())
    .handler(async ({ context, input }) => {
      const user = await context.db.user.findUnique({
        where: { id: input.id },
      });
      if (!user) throw new ORPCError('NOT_FOUND');

      context.logger.info('Set user verified status');
      return await context.db.user.update({
        where: { id: input.id },
        data: { verifiedAt: input.verified ? new Date() : null },
      });
    }),

  // For a user who lost their authenticator app and backup codes: turns
  // two-factor authentication off so they can sign in and set it up again
  resetTwoFactor: protectedProcedure({
    permission: {
      user: ['update'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}/two-factor/reset',
      tags,
    })
    .input(z.object({ id: z.string() }))
    .output(zUser())
    .handler(async ({ context, input }) => {
      if (context.user.id === input.id) {
        throw new ORPCError('BAD_REQUEST', {
          message:
            'Turn off your own two-factor authentication from your account',
        });
      }
      const user = await context.db.user.findUnique({
        where: { id: input.id },
      });
      if (!user) throw new ORPCError('NOT_FOUND');

      context.logger.info({ userId: input.id }, 'Resetting two-factor');
      const [, updated] = await context.db.$transaction([
        context.db.twoFactor.deleteMany({ where: { userId: input.id } }),
        context.db.user.update({
          where: { id: input.id },
          data: { twoFactorEnabled: false },
        }),
      ]);
      return updated;
    }),

  passwordStatus: protectedProcedure({ permission: { user: ['list'] } })
    .route({ method: 'GET', path: '/users/{id}/password', tags })
    .input(z.object({ id: z.string() }))
    .output(z.object({ hasPassword: z.boolean() }))
    .handler(async ({ input }) => ({
      hasPassword: await hasPassword(input.id),
    })),

  // For people who cannot receive the email code: an administrator gives
  // them a password and they can change it from their account
  setPassword: protectedProcedure({
    permission: {
      user: ['update'],
    },
  })
    .route({ method: 'POST', path: '/users/{id}/password', tags })
    .input(z.object({ id: z.string(), newPassword: zPassword() }))
    .output(z.void())
    .handler(async ({ context, input }) => {
      const user = await context.db.user.findUnique({
        where: { id: input.id },
        select: { id: true },
      });
      if (!user) throw new ORPCError('NOT_FOUND');
      await setPassword(input.id, input.newPassword);
      context.logger.info({ userId: input.id }, 'Password set by an admin');
    }),

  banUser: protectedProcedure({
    permission: {
      user: ['update'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}/ban',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
        reason: z.string().optional(),
        banExpires: z.coerce.date().optional(),
      })
    )
    .output(zUser())
    .handler(async ({ context, input }) => {
      if (context.user.id === input.id) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'You cannot ban yourself',
        });
      }
      const user = await context.db.user.findUnique({
        where: { id: input.id },
      });
      if (!user) throw new ORPCError('NOT_FOUND');

      context.logger.info('Banning user');
      return await context.db.user.update({
        where: { id: input.id },
        data: {
          banned: true,
          banReason: input.reason ?? null,
          banExpires: input.banExpires ?? null,
        },
      });
    }),

  unbanUser: protectedProcedure({
    permission: {
      user: ['update'],
    },
  })
    .route({
      method: 'POST',
      path: '/users/{id}/unban',
      tags,
    })
    .input(
      z.object({
        id: z.string(),
      })
    )
    .output(zUser())
    .handler(async ({ context, input }) => {
      const user = await context.db.user.findUnique({
        where: { id: input.id },
      });
      if (!user) throw new ORPCError('NOT_FOUND');

      context.logger.info('Unbanning user');
      return await context.db.user.update({
        where: { id: input.id },
        data: { banned: false, banReason: null, banExpires: null },
      });
    }),

  getUserRoles: protectedProcedure({
    permission: { role: ['read'] },
  })
    .route({ method: 'GET', path: '/users/{id}/roles', tags })
    .input(z.object({ id: z.string() }))
    .output(z.array(zRole()))
    .handler(async ({ context, input }) => {
      context.logger.info('Getting user roles');
      const user = await context.db.user.findUnique({
        where: { id: input.id },
        include: {
          roles: {
            include: {
              role: {
                include: {
                  permissions: { include: { permission: true } },
                  _count: { select: { userAssignments: true } },
                  externalSystem: {
                    include: { modules: { orderBy: { order: 'asc' } } },
                  },
                },
              },
            },
          },
        },
      });
      if (!user) throw new ORPCError('NOT_FOUND');
      return user.roles.map((a) => a.role);
    }),

  updateUserRoles: protectedProcedure({
    permission: { user: ['update'] },
  })
    .route({ method: 'POST', path: '/users/{id}/roles', tags })
    .input(z.object({ id: z.string(), roleIds: z.array(z.string()) }))
    .output(z.void())
    .handler(async ({ context, input }) => {
      context.logger.info('Updating user roles');

      if (input.id === context.user.id) {
        throw new ORPCError('FORBIDDEN', {
          message: 'Cannot change your own roles',
        });
      }

      // Assigning or removing an identity-center role requires holding all
      // of its permissions (external-system roles are not restricted)
      const current = await context.db.userRoleAssignment.findMany({
        where: { userId: input.id },
        select: { roleId: true },
      });
      const currentIds = current.map((a) => a.roleId);
      const changedIds = [
        ...input.roleIds.filter((id) => !currentIds.includes(id)),
        ...currentIds.filter((id) => !input.roleIds.includes(id)),
      ];
      const changedLocalRoles = await context.db.role.findMany({
        where: { id: { in: changedIds }, systemId: null },
        include: { permissions: { include: { permission: true } } },
      });
      await assertRequesterHolds(
        context.db,
        context.user.id,
        changedLocalRoles.flatMap((role) =>
          role.permissions.map(({ permission }) => ({
            subject: permission.subject,
            action: permission.action,
          }))
        )
      );

      // Who gave or took away each role by hand is kept (acceso.historial_rol)
      const names = new Map(
        (
          await context.db.role.findMany({
            where: { id: { in: changedIds } },
            select: { id: true, name: true },
          })
        ).map((role) => [role.id, role.name])
      );
      await context.db.$transaction([
        context.db.userRoleAssignment.deleteMany({
          where: { userId: input.id },
        }),
        context.db.userRoleAssignment.createMany({
          data: input.roleIds.map((roleId) => ({ userId: input.id, roleId })),
        }),
        context.db.historialRol.createMany({
          data: changedIds.map((roleId) => ({
            userId: input.id,
            roleId,
            rol: names.get(roleId) ?? '',
            accion: currentIds.includes(roleId)
              ? ('QUITAR' as const)
              : ('ASIGNAR' as const),
            origen: 'Pantalla Usuarios',
            registradoPorId: context.user.id,
          })),
        }),
      ]);
    }),
};
