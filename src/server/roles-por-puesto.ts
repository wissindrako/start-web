/**
 * Roles by post: a user holds, on a given day, the roles of the rules in
 * force (acceso.regla_rol) that one of their posts meets. They are never
 * stored on the user, so they follow any change at once: a new designation,
 * an acting appointment that ends, a contract that expires or a rule moved
 * from one post to another. Who had which role on a past day comes from the
 * post history (movilidad.asignacion) and the rules in force that day.
 *
 * The posts counted are those held on that day (titular, acting, substitute,
 * rotation, commission) and those of whoever delegated to the user
 * (movilidad.delegacion) while the delegation lasts. Without a post of their
 * own, the one of a contract that just ended still counts for the days set in
 * the access settings (plazo-acceso.ts).
 */
import type { db } from '@/server/db';
import { contratosEnPlazo, diasDePlazo } from '@/server/plazo-acceso';

type Db = typeof db;

/**
 * The day in Bolivia of a moment, at 00:00 UTC as the HR dates are stored: a
 * post gives its roles until its last day ends here, not at 20:00 (UTC)
 */
export const dia = (date = new Date()) =>
  new Date(
    `${date.toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' })}T00:00:00Z`
  );

/** Text compared without accents, case or extra spaces */
export const plano = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

export type CriterioRegla = {
  denominacion: string | null;
  dependenciaCodigo: string | null;
};

/** Every criterion that is set must match; an empty rule matches any post */
export const cumpleRegla = (
  regla: CriterioRegla,
  puesto: { denominacion: string; dependenciaCodigo: string }
) =>
  (!regla.denominacion ||
    plano(regla.denominacion) === plano(puesto.denominacion)) &&
  (!regla.dependenciaCodigo ||
    regla.dependenciaCodigo === puesto.dependenciaCodigo);

const vigenteEl = (d: Date) => ({
  desde: { lte: d },
  OR: [{ hasta: null }, { hasta: { gte: d } }],
});

export const reglaVigenteEl = (d: Date) => ({
  vigenteDesde: { lte: d },
  OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: d } }],
});

/** Posts the person holds that day, by assignment or delegation */
async function puestosDe(prisma: Db, personaId: string, d: Date) {
  const delegaciones = await prisma.delegacion.findMany({
    where: { delegadoPersonaId: personaId, ...vigenteEl(d) },
    select: { delegantePersonaId: true },
  });
  const asignaciones = await prisma.asignacion.findMany({
    where: {
      personaId: {
        in: [personaId, ...delegaciones.map((x) => x.delegantePersonaId)],
      },
      ...vigenteEl(d),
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
  const terminados = asignaciones.some((a) => a.personaId === personaId)
    ? []
    : await contratosEnPlazo(prisma, [personaId], d, await diasDePlazo(prisma));
  return [...asignaciones, ...terminados].map(({ puesto }) => ({
    denominacion: puesto.denominacion,
    dependenciaCodigo: puesto.dependencia.codigo,
  }));
}

/** Roles the user gets from their posts on a day (today by default) */
export async function rolesPorPuesto(
  prisma: Db,
  userId: string,
  fecha = new Date()
) {
  const persona = await prisma.personalData.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!persona) return [];
  const d = dia(fecha);
  const puestos = await puestosDe(prisma, persona.id, d);
  if (!puestos.length) return [];
  const reglas = await prisma.reglaRol.findMany({
    where: reglaVigenteEl(d),
    select: {
      denominacion: true,
      dependenciaCodigo: true,
      role: { select: { id: true, name: true, systemId: true } },
    },
  });
  const roles = new Map<
    string,
    { id: string; name: string; systemId: string | null }
  >();
  for (const regla of reglas) {
    if (puestos.some((puesto) => cumpleRegla(regla, puesto))) {
      roles.set(regla.role.id, regla.role);
    }
  }
  return [...roles.values()];
}
