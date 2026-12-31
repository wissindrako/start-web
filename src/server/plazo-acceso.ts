/**
 * Access after a contract ends: the roles come from the post in force, so
 * whoever ends a contract loses them that night, even with work to finish or
 * a new contract RR.HH. has not loaded yet. The access settings keep them for
 * some calendar days more (contractGraceDays, 0: none).
 *
 * Only for people without any post in force, only posts by contract (not a
 * planta item) and never once RR.HH. registered how it ended (baja,
 * conclusión…: movimientoFin). RR.HH.'s dates do not change: the post still
 * shows as ended, and documents that name who holds it do not count this.
 */
import type { db } from '@/server/db';

type Db = typeof db;

/** Kinds of link (parametrica.tipo_vinculo) held by contract, with an end */
export const VINCULOS_POR_CONTRATO = ['EVENTUAL', 'CONSULTOR'];

/** A day-only date some calendar days later (or before) */
export const masDias = (fecha: Date, dias: number) =>
  new Date(fecha.getTime() + dias * 24 * 60 * 60 * 1000);

/** Last day with access of a contract that ended on `hasta` (its last day) */
export const accesoHasta = (hasta: Date, dias: number) => masDias(hasta, dias);

export const diasDePlazo = async (prisma: Db) =>
  (
    await prisma.accessSettings.findFirst({
      select: { contractGraceDays: true },
    })
  )?.contractGraceDays ?? 0;

/** Contracts that ended before `hoy` and still give access on it */
export const contratoEnPlazoWhere = (hoy: Date, dias: number) => ({
  tipo: 'TITULAR' as const,
  movimientoFinId: null,
  hasta: { gte: masDias(hoy, -dias), lt: hoy },
  puesto: { tipoVinculo: { codigo: { in: VINCULOS_POR_CONTRATO } } },
  // Nobody with a post in force: that one decides
  persona: {
    asignaciones: {
      none: {
        desde: { lte: hoy },
        OR: [{ hasta: null }, { hasta: { gte: hoy } }],
      },
    },
  },
});

/** The ended contracts that still give access, a head post first, then the most recent */
export const contratosEnPlazo = async (
  prisma: Db,
  personaIds: string[],
  hoy: Date,
  dias: number
) => {
  if (!dias || !personaIds.length) return [];
  return prisma.asignacion.findMany({
    where: {
      personaId: { in: personaIds },
      ...contratoEnPlazoWhere(hoy, dias),
    },
    select: {
      personaId: true,
      tipo: true,
      hasta: true,
      persona: {
        select: { nombre: true, primerApellido: true, segundoApellido: true },
      },
      puesto: {
        select: {
          denominacion: true,
          dependencia: { select: { codigo: true } },
        },
      },
    },
    orderBy: [{ puesto: { esJefatura: 'desc' } }, { desde: 'desc' }],
  });
};

/** Everybody who would have access today only because of these days */
export const personasEnPlazo = async (prisma: Db, hoy: Date, dias: number) =>
  dias
    ? prisma.asignacion.findMany({
        where: contratoEnPlazoWhere(hoy, dias),
        distinct: ['personaId'],
        select: { personaId: true },
      })
    : [];
