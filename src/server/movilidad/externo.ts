/**
 * What other systems ask the SAP through the external API (scope hr:read):
 * who exercised each head on a date and the post a person held on a date.
 * Both read the SQL functions of prisma/ddl, so cover (suplencia, interino…)
 * and delegations count the same as in RR.HH.'s own screens.
 */
import type { db as Db } from '@/server/db';
import type { TipoAsignacion } from '@/server/db/generated/client';

type Client = typeof Db;

export type JefaturaExterna = {
  unitCode: string;
  unitName: string;
  position: string;
  /** Null: the head was vacant on that date */
  name: string | null;
  email: string | null;
  kind: TipoAsignacion | null;
  byDelegation: boolean;
  /** Who delegated (only when byDelegation) */
  delegatorName: string | null;
};

/**
 * Every head post in force on the date, one per dependency, with whoever
 * exercised it (jefatura_en_fecha). The position is the post they held
 * (it may be another head post of the same dependency); vacant heads keep
 * the post's title and no name.
 */
export async function jefaturasEnFecha(
  db: Client,
  fecha: Date
): Promise<JefaturaExterna[]> {
  const rows = await db.$queryRaw<
    {
      unit_code: string;
      unit_name: string;
      position: string;
      name: string | null;
      email: string | null;
      kind: TipoAsignacion | null;
      by_delegation: boolean | null;
      delegator_name: string | null;
    }[]
  >`SELECT DISTINCT ON (d.codigo)
           d.codigo AS unit_code,
           d.nombre AS unit_name,
           coalesce(pa.denominacion, p.denominacion) AS position,
           nullif(concat_ws(' ', pe.nombre, pe."primerApellido", pe."segundoApellido"), '') AS name,
           coalesce(lower(u.email), lower(pe.correo)) AS email,
           j.tipo AS kind,
           j.por_delegacion AS by_delegation,
           nullif(concat_ws(' ', dl.nombre, dl."primerApellido", dl."segundoApellido"), '') AS delegator_name
      FROM organizacion.dependencia d
      JOIN movilidad.puesto p
        ON p.dependencia_id = d.id
       AND p.es_jefatura
       AND p.vigente_desde <= ${fecha}::date
       AND (p.vigente_hasta IS NULL OR p.vigente_hasta >= ${fecha}::date)
      LEFT JOIN LATERAL movilidad.jefatura_en_fecha(d.id, ${fecha}::date) j ON true
      LEFT JOIN movilidad.asignacion a ON a.id = j.asignacion_id
      LEFT JOIN movilidad.puesto pa ON pa.id = a.puesto_id
      LEFT JOIN personal.persona pe ON pe.id = j.persona_id
      LEFT JOIN identidad."user" u ON u.id = pe."userId"
      LEFT JOIN personal.persona dl ON dl.id = j.delegante_persona_id
     WHERE d.vigente_desde <= ${fecha}::date
       AND (d.vigente_hasta IS NULL OR d.vigente_hasta >= ${fecha}::date)
     ORDER BY d.codigo, (pa.id = p.id) DESC NULLS LAST, p.vigente_desde DESC`;

  return rows.map((row) => ({
    unitCode: row.unit_code,
    unitName: row.unit_name,
    position: row.position,
    name: row.name,
    email: row.email,
    kind: row.kind,
    byDelegation: !!row.by_delegation,
    delegatorName: row.by_delegation ? row.delegator_name : null,
  }));
}

export type PuestoExterno = {
  email: string;
  name: string;
  position: string;
  unitCode: string;
  kind: TipoAsignacion;
};

/**
 * The post each person (by account or institutional email) held on the
 * date. With several assignments at once, a head post wins, then the most
 * recent one. People without an assignment on that date are left out.
 */
export async function puestosEnFecha(
  db: Client,
  fecha: Date,
  emails: string[]
): Promise<PuestoExterno[]> {
  const wanted = [...new Set(emails.map((e) => e.trim().toLowerCase()))];
  if (!wanted.length) return [];
  const rows = await db.$queryRaw<
    {
      email: string;
      name: string;
      position: string;
      unit_code: string;
      kind: TipoAsignacion;
    }[]
  >`SELECT DISTINCT ON (e.email)
           e.email,
           concat_ws(' ', pe.nombre, pe."primerApellido", pe."segundoApellido") AS name,
           x.denominacion AS position,
           d.codigo AS unit_code,
           x.tipo AS kind
      FROM unnest(${wanted}::text[]) AS e(email)
      JOIN personal.persona pe ON true
      LEFT JOIN identidad."user" u ON u.id = pe."userId"
      JOIN movilidad.asignaciones_en_fecha(${fecha}::date) x ON x.persona_id = pe.id
      JOIN organizacion.dependencia d ON d.id = x.dependencia_id
     WHERE lower(u.email) = e.email OR lower(pe.correo) = e.email
     ORDER BY e.email, x.es_jefatura DESC, x.desde DESC`;

  return rows.map((row) => ({
    email: row.email,
    name: row.name,
    position: row.position,
    unitCode: row.unit_code,
    kind: row.kind,
  }));
}
