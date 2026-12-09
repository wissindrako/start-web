/**
 * Queries of the SOA (Organización Administrativa, R.S. 217055): the organic
 * structure on a date (dependencies and the organization chart) and the
 * dependency choices of the forms. Posts are not here: they belong to the SAP
 * and live in src/server/movilidad.
 */
import type { NivelJerarquico } from '@/features/organizacion/schema';
import type { db as Db } from '@/server/db';

type Client = typeof Db;

/** Today in Bolivia as a day-only date (what @db.Date columns hold) */
const hoy = () =>
  new Date(
    `${new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' })}T00:00:00Z`
  );

/** 'YYYY-MM-DD' (or nothing: today) → day-only date */
export const dia = (value?: string | null) =>
  value ? new Date(`${value}T00:00:00Z`) : hoy();

const nombreDe = (p: {
  nombre: string | null;
  primerApellido: string | null;
  segundoApellido: string | null;
}) => [p.nombre, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ');

const vigenteEn = (fecha: Date) => ({
  desde: { lte: fecha },
  OR: [{ hasta: null }, { hasta: { gte: fecha } }],
});

// ─── Org chart ───────────────────────────────────────────────────────────────

export async function organigrama(db: Client, fecha: Date) {
  const [dependencias, jefaturas, conteos, puestos] = await Promise.all([
    db.dependencia.findMany({
      where: {
        vigenteDesde: { lte: fecha },
        OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fecha } }],
      },
      orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
    }),
    db.$queryRaw<
      {
        dependencia_id: string;
        persona_id: string;
        tipo: string;
        por_delegacion: boolean;
      }[]
    >`SELECT d.id AS dependencia_id, j.persona_id, j.tipo::text AS tipo, j.por_delegacion
      FROM organizacion.dependencia d
      CROSS JOIN LATERAL movilidad.jefatura_en_fecha(d.id, ${fecha}::date) j`,
    db.$queryRaw<{ dependencia_id: string; personas: number }[]>`
      SELECT dependencia_id, count(DISTINCT persona_id)::int AS personas
      FROM movilidad.asignaciones_en_fecha(${fecha}::date)
      GROUP BY dependencia_id`,
    db.puesto.findMany({
      where: {
        vigenteDesde: { lte: fecha },
        OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fecha } }],
      },
      select: {
        dependenciaId: true,
        asignaciones: { where: vigenteEn(fecha), select: { id: true } },
      },
    }),
  ]);
  const jefes = await db.personalData.findMany({
    where: { id: { in: jefaturas.map((j) => j.persona_id) } },
    include: {
      user: { select: { image: true, imageThumbnail: true } },
    },
  });
  const jefeById = new Map(jefes.map((j) => [j.id, j]));
  const personas = new Map(conteos.map((c) => [c.dependencia_id, c.personas]));

  return dependencias.map((d) => {
    const jefatura = jefaturas.find((j) => j.dependencia_id === d.id);
    const jefe = jefatura ? jefeById.get(jefatura.persona_id) : undefined;
    const propios = puestos.filter((p) => p.dependenciaId === d.id);
    return {
      id: d.id,
      codigo: d.codigo,
      sigla: d.sigla,
      nombre: d.nombre,
      nivel: d.nivel,
      nivelJerarquico: d.nivelJerarquico,
      padreId: d.padreId,
      jefe: jefe
        ? {
            id: jefe.id,
            nombre: nombreDe(jefe),
            tipo: jefatura!.tipo,
            porDelegacion: jefatura!.por_delegacion,
            // Account photo (MinIO key), if the person has an account
            imagen: jefe.user?.imageThumbnail ?? jefe.user?.image ?? null,
          }
        : null,
      personas: personas.get(d.id) ?? 0,
      puestos: propios.length,
      vacantes: propios.filter((p) => p.asignaciones.length === 0).length,
    };
  });
}

// ─── Dependencies ────────────────────────────────────────────────────────────

export async function listarDependencias(db: Client, fecha: Date = hoy()) {
  return db.dependencia.findMany({
    where: { OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fecha } }] },
    select: { id: true, codigo: true, sigla: true, nombre: true },
    orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
  });
}

/** Choices for the forms: dependencies of the organic structure */
export async function opcionesOrganizacion(db: Client) {
  return { dependencias: await listarDependencias(db) };
}

/**
 * Sets the hierarchical level of a dependency (null: inherits its parent's).
 * The spreadsheet of RR.HH. sets it too when it has that column.
 */
export async function cambiarNivelJerarquico(
  db: Client,
  id: string,
  nivelJerarquico: NivelJerarquico | null
) {
  const { codigo } = await db.dependencia.update({
    where: { id },
    data: { nivelJerarquico },
    select: { codigo: true },
  });
  return { id, codigo, nivelJerarquico };
}
