import { ORPCError } from '@orpc/client';
import { z } from 'zod';

import { pageArgs, zPage, zPageInput, zSortInput } from '@/lib/pagination';

import type { ReglaRolSortKey } from '@/features/movilidad/schema';
import { reglaRolSortKeys, zReglaRolFila } from '@/features/movilidad/schema';
import type { db as Db } from '@/server/db';
import { Prisma } from '@/server/db/generated/client';
import { dia } from '@/server/movilidad/consultas';
import { protectedProcedure } from '@/server/orpc';
import { cumpleRegla, reglaVigenteEl } from '@/server/roles-por-puesto';

const tags = ['roles por cargo'];
const zDia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const reader = () => protectedProcedure({ permission: { role: ['read'] } });
const editor = () => protectedProcedure({ permission: { role: ['update'] } });

type Client = typeof Db;

const zCriterio = z
  .object({
    denominacion: z.string().trim().nullish(),
    dependenciaCodigo: z.string().trim().nullish(),
  })
  .transform((value) => ({
    denominacion: value.denominacion || null,
    dependenciaCodigo: value.dependenciaCodigo || null,
  }));

const reglaInclude = {
  role: {
    select: {
      id: true,
      name: true,
      externalSystem: { select: { name: true } },
    },
  },
  registradoPor: { select: { name: true } },
} satisfies Prisma.ReglaRolInclude;

type ReglaConRelaciones = Prisma.ReglaRolGetPayload<{
  include: typeof reglaInclude;
}>;

/** The posts in force on the day, as a rule compares them */
const puestosVigentes = async (db: Client, d: Date) => {
  const asignaciones = await db.asignacion.findMany({
    where: {
      desde: { lte: d },
      OR: [{ hasta: null }, { hasta: { gte: d } }],
    },
    select: {
      personaId: true,
      puesto: {
        select: {
          denominacion: true,
          dependencia: { select: { codigo: true } },
        },
      },
    },
  });
  return asignaciones.map((a) => ({
    personaId: a.personaId,
    denominacion: a.puesto.denominacion,
    dependenciaCodigo: a.puesto.dependencia.codigo,
  }));
};

type PuestosVigentes = Awaited<ReturnType<typeof puestosVigentes>>;

const filaRegla = (
  regla: ReglaConRelaciones,
  puestos: PuestosVigentes,
  d: Date
) => ({
  id: regla.id,
  rol: { id: regla.role.id, nombre: regla.role.name },
  sistema: regla.role.externalSystem?.name ?? null,
  denominacion: regla.denominacion,
  dependenciaCodigo: regla.dependenciaCodigo,
  vigenteDesde: regla.vigenteDesde,
  vigenteHasta: regla.vigenteHasta,
  vigente:
    regla.vigenteDesde <= d && (!regla.vigenteHasta || regla.vigenteHasta >= d),
  observaciones: regla.observaciones,
  registradoPor: regla.registradoPor?.name ?? null,
  personas: new Set(
    puestos.filter((p) => cumpleRegla(regla, p)).map((p) => p.personaId)
  ).size,
});

/**
 * Roles by post (acceso.regla_rol): who gets each role from the post they
 * hold. Rules are never deleted: they are closed on a day, and moving a role
 * to another post closes the rule and opens a new one, so who had which role
 * when stays known.
 */
export default {
  // Rules in force on a day (today by default), or all with their history;
  // each one with how many people get it that day
  listar: reader()
    .route({ method: 'GET', path: '/roles-por-cargo', tags })
    .input(
      z.object({ fecha: zDia.optional(), todas: z.boolean().default(false) })
    )
    .handler(async ({ context, input }) => {
      const d = dia(input.fecha);
      const [reglas, puestos] = await Promise.all([
        context.db.reglaRol.findMany({
          where: input.todas ? {} : reglaVigenteEl(d),
          include: reglaInclude,
          orderBy: [{ role: { name: 'asc' } }, { vigenteDesde: 'desc' }],
        }),
        puestosVigentes(context.db, d),
      ]);
      return reglas.map((regla) => filaRegla(regla, puestos, d));
    }),

  // The same rules, a numbered page at a time (the roles-by-post screen)
  pagina: reader()
    .route({ method: 'GET', path: '/roles-por-cargo/page', tags })
    .input(
      zPageInput()
        .extend(zSortInput(reglaRolSortKeys).shape)
        .extend({
          fecha: zDia.optional(),
          todas: z.boolean().default(false),
        })
    )
    .output(zPage(zReglaRolFila()))
    .handler(async ({ context, input }) => {
      const d = dia(input.fecha);
      const where: Prisma.ReglaRolWhereInput = input.todas
        ? {}
        : reglaVigenteEl(d);
      const dir = input.sortDesc ? 'desc' : 'asc';
      const sortOrder: Record<
        ReglaRolSortKey,
        Prisma.ReglaRolOrderByWithRelationInput[]
      > = {
        rol: [{ role: { name: dir } }],
        desde: [{ vigenteDesde: dir }],
      };

      const [total, reglas, puestos] = await Promise.all([
        context.db.reglaRol.count({ where }),
        context.db.reglaRol.findMany({
          where,
          include: reglaInclude,
          // Stable: the role name, the start date and the id break ties
          orderBy: [
            ...(input.sortBy ? sortOrder[input.sortBy] : []),
            { role: { name: 'asc' } },
            { vigenteDesde: 'desc' },
            { id: 'asc' },
          ],
          ...pageArgs(input),
        }),
        puestosVigentes(context.db, d),
      ]);
      return {
        items: reglas.map((regla) => filaRegla(regla, puestos, d)),
        total,
        page: input.page,
        pageSize: input.pageSize,
      };
    }),

  // What a rule can point to: roles, post names and dependencies in use
  opciones: reader()
    .route({ method: 'GET', path: '/roles-por-cargo/opciones', tags })
    .handler(async ({ context }) => {
      const [roles, puestos, dependencias] = await Promise.all([
        context.db.role.findMany({
          select: {
            id: true,
            name: true,
            externalSystem: { select: { name: true } },
          },
          orderBy: { name: 'asc' },
        }),
        context.db.puesto.findMany({
          distinct: ['denominacion'],
          select: { denominacion: true },
          orderBy: { denominacion: 'asc' },
        }),
        context.db.dependencia.findMany({
          select: { codigo: true, nombre: true },
          orderBy: { codigo: 'asc' },
        }),
      ]);
      return {
        roles: roles.map((r) => ({
          id: r.id,
          nombre: r.name,
          sistema: r.externalSystem?.name ?? null,
        })),
        denominaciones: puestos.map((p) => p.denominacion),
        dependencias,
      };
    }),

  crear: editor()
    .route({ method: 'POST', path: '/roles-por-cargo', tags })
    .input(
      z.object({
        roleId: z.string().uuid(),
        criterio: zCriterio,
        desde: zDia,
        observaciones: z.string().nullish(),
      })
    )
    .handler(async ({ context, input }) => {
      context.logger.info('Create role rule');
      const created = await context.db.reglaRol.create({
        data: {
          roleId: input.roleId,
          ...input.criterio,
          vigenteDesde: dia(input.desde),
          observaciones: input.observaciones || null,
          registradoPorId: context.user.id,
        },
      });
      return { id: created.id };
    }),

  // Ends a rule on a day (inclusive): from the next one nobody gets the role
  // by it. With "a" it moves the role to another post: a new rule from the
  // next day, in the same step
  cerrar: editor()
    .route({ method: 'POST', path: '/roles-por-cargo/{id}/cerrar', tags })
    .input(
      z.object({
        id: z.string().uuid(),
        hasta: zDia,
        observaciones: z.string().nullish(),
        a: zCriterio.optional(),
      })
    )
    .handler(async ({ context, input }) => {
      const current = await context.db.reglaRol.findUnique({
        where: { id: input.id },
      });
      if (!current) throw new ORPCError('NOT_FOUND');
      if (current.vigenteHasta) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'La regla ya estaba cerrada',
        });
      }
      const hasta = dia(input.hasta);
      if (hasta < current.vigenteDesde) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'La regla termina antes de empezar',
        });
      }
      const observaciones = input.observaciones || null;
      context.logger.info('Close role rule');
      await context.db.$transaction([
        context.db.reglaRol.update({
          where: { id: input.id },
          data: {
            vigenteHasta: hasta,
            observaciones:
              [current.observaciones, observaciones]
                .filter(Boolean)
                .join(' · ') || null,
          },
        }),
        ...(input.a
          ? [
              context.db.reglaRol.create({
                data: {
                  roleId: current.roleId,
                  ...input.a,
                  vigenteDesde: new Date(hasta.getTime() + 86_400_000),
                  observaciones,
                  registradoPorId: context.user.id,
                },
              }),
            ]
          : []),
      ]);
      return { id: input.id };
    }),
};
