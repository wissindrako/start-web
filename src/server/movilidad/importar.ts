/**
 * Compares RR.HH.'s spreadsheet (already read and checked by planilla.ts)
 * with the database and, when asked, saves it: all or nothing, in one
 * transaction. Importing the same file twice changes nothing: every row is
 * found by its key (dependency code, post code, C.I., person + post + start).
 *
 * What it never does: delete. A dependency, post, person or assignment that
 * is not in the spreadsheet stays as it is (closing one is done by setting
 * its end date, so the history is kept).
 */
import { isEmailDomainAllowed } from '@/features/access-settings/domains';
import { getAccessSettings } from '@/server/access-settings';
import type { db as Db } from '@/server/db';

import {
  type AsignacionRow,
  fecha,
  type Issue,
  type Planilla,
  seSuperponen,
} from './planilla';

type Client = typeof Db;
type Tx = Parameters<Parameters<Client['$transaction']>[0]>[0];

export type Conteo = { nuevas: number; cambian: number; iguales: number };
export const HOJAS = [
  'dependencias',
  'puestos',
  'personas',
  'asignaciones',
  'delegaciones',
] as const;
export type Resumen = Record<(typeof HOJAS)[number], Conteo> & {
  /** Assignments that would get their end movement (movimientoFinId) */
  bajas: number;
  /** Accounts created for people in a current post with no account yet */
  cuentas: number;
};

const conteo = (): Conteo => ({ nuevas: 0, cambian: 0, iguales: 0 });
const time = (date: Date | null | undefined) => date?.getTime() ?? null;
const same = (a: unknown, b: unknown) => {
  if (a instanceof Date || b instanceof Date) {
    return time(a as Date | null) === time(b as Date | null);
  }
  return (a ?? null) === (b ?? null);
};
const changed = (
  current: Record<string, unknown>,
  next: Record<string, unknown>
) => Object.keys(next).some((field) => !same(current[field], next[field]));

export async function importarPlanilla(
  db: Client,
  planilla: Planilla,
  {
    aplicar,
    registradoPorId = null,
  }: { aplicar: boolean; registradoPorId?: string | null }
): Promise<{
  resumen: Resumen;
  errores: Issue[];
  avisos: Issue[];
  aplicado: boolean;
}> {
  const errores: Issue[] = [];
  const avisos: Issue[] = [];
  const resumen: Resumen = {
    dependencias: conteo(),
    puestos: conteo(),
    personas: conteo(),
    asignaciones: conteo(),
    delegaciones: conteo(),
    bajas: 0,
    cuentas: 0,
  };

  // ── What is already there ───────────────────────────────────────────────
  const [vinculos, movimientos, dependencias, puestos, personas] =
    await Promise.all([
      db.tipoVinculo.findMany(),
      db.tipoMovimiento.findMany(),
      db.dependencia.findMany(),
      db.puesto.findMany(),
      db.personalData.findMany({
        where: { numeroDocumento: { in: planilla.personas.map((p) => p.ci) } },
      }),
    ]);
  const vinculoId = new Map(vinculos.map((v) => [v.codigo, v.id]));
  const movimientoId = new Map(movimientos.map((m) => [m.codigo, m.id]));
  const depByCode = new Map(dependencias.map((d) => [d.codigo, d]));
  const puestoByCode = new Map(puestos.map((p) => [p.codigo, p]));
  const personaByCi = new Map(personas.map((p) => [p.numeroDocumento!, p]));

  for (const p of planilla.puestos) {
    if (!vinculoId.has(p.tipoVinculo)) {
      errores.push({
        hoja: 'Puestos',
        fila: p.fila,
        mensaje: `Tipo de vínculo ${p.tipoVinculo} no existe en parametrica.tipo_vinculo`,
      });
    }
  }
  errores.push(...movimientosInexistentes(planilla.asignaciones, movimientoId));

  // Accounts: linked by the institutional email, or created for who holds a post
  const { linkUser, crearCuenta } = await planearCuentas(db, planilla, {
    personaByCi,
    errores,
    avisos,
  });
  resumen.cuentas = crearCuenta.size;

  // ── Dependencias ─────────────────────────────────────────────────────────
  for (const d of planilla.dependencias) {
    const current = depByCode.get(d.codigo);
    const next = {
      sigla: d.sigla,
      nombre: d.nombre,
      nivel: d.nivel,
      // Without the column the import leaves the hierarchical level as it is
      ...(d.nivelJerarquico !== undefined && {
        nivelJerarquico: d.nivelJerarquico,
      }),
      orden: d.orden,
      vigenteDesde: d.vigenteDesde,
      vigenteHasta: d.vigenteHasta,
      observaciones: d.observaciones,
    };
    const parentChanged =
      current &&
      (current.padreId ?? null) !==
        (d.padre ? (depByCode.get(d.padre)?.id ?? 'new') : null);
    if (!current) resumen.dependencias.nuevas++;
    else if (changed(current, next) || parentChanged)
      resumen.dependencias.cambian++;
    else resumen.dependencias.iguales++;
  }

  // ── Puestos ──────────────────────────────────────────────────────────────
  for (const p of planilla.puestos) {
    const current = puestoByCode.get(p.codigo);
    const next = {
      tipoVinculoId: vinculoId.get(p.tipoVinculo),
      numero: p.numero,
      denominacion: p.denominacion,
      esJefatura: p.esJefatura,
      vigenteDesde: p.vigenteDesde,
      vigenteHasta: p.vigenteHasta,
      observaciones: p.observaciones,
    };
    const depChanged =
      current && current.dependenciaId !== depByCode.get(p.dependencia)?.id;
    if (!current) resumen.puestos.nuevas++;
    else if (changed(current, next) || depChanged) resumen.puestos.cambian++;
    else resumen.puestos.iguales++;
  }

  // ── Personas ─────────────────────────────────────────────────────────────
  const personaData = (p: Planilla['personas'][number]) => ({
    nombre: p.nombre,
    primerApellido: p.primerApellido,
    segundoApellido: p.segundoApellido,
    tipoDocumento: 'CI',
    complementoDocumento: p.complemento,
    fechaNacimiento: p.fechaNacimiento,
    genero: p.genero,
    telefono: p.telefono,
    correo: p.correo,
  });
  for (const p of planilla.personas) {
    const current = personaByCi.get(p.ci);
    const next = personaData(p);
    const userChanged =
      current &&
      (crearCuenta.has(p.ci) ||
        (linkUser.has(p.ci) && current.userId !== linkUser.get(p.ci)));
    if (!current) resumen.personas.nuevas++;
    else if (changed(current, next) || userChanged) resumen.personas.cambian++;
    else resumen.personas.iguales++;
  }

  // ── Asignaciones ─────────────────────────────────────────────────────────
  const existingAssignments = await db.asignacion.findMany({
    where: {
      puesto: { codigo: { in: planilla.puestos.map((p) => p.codigo) } },
    },
    include: {
      puesto: { select: { codigo: true } },
      persona: { select: { numeroDocumento: true } },
    },
  });
  const assignmentKey = (ci: string, puesto: string, desde: Date) =>
    `${ci}|${puesto}|${desde.getTime()}`;
  const existingByKey = new Map(
    existingAssignments.map((a) => [
      assignmentKey(a.persona.numeroDocumento ?? '', a.puesto.codigo, a.desde),
      a,
    ])
  );
  const inSheet = new Set(
    planilla.asignaciones.map((a) => assignmentKey(a.ci, a.puesto, a.desde))
  );
  for (const a of planilla.asignaciones) {
    const current = existingByKey.get(assignmentKey(a.ci, a.puesto, a.desde));
    const next = {
      tipo: a.tipo,
      hasta: a.hasta,
      observaciones: a.observaciones,
    };
    if (!current) resumen.asignaciones.nuevas++;
    else if (changed(current, next)) resumen.asignaciones.cambian++;
    else resumen.asignaciones.iguales++;
    // The end movement is recorded once, the first time the row asks for it
    if (a.tipoMovimientoFin && !current?.movimientoFinId) resumen.bajas++;
    // A titular already in the database (not in this file) for the same dates
    const clash =
      a.tipo === 'TITULAR' &&
      existingAssignments.find(
        (other) =>
          other.tipo === 'TITULAR' &&
          other.puesto.codigo === a.puesto &&
          !inSheet.has(
            assignmentKey(
              other.persona.numeroDocumento ?? '',
              other.puesto.codigo,
              other.desde
            )
          ) &&
          seSuperponen(a, other)
      );
    if (clash) {
      errores.push({
        hoja: 'Asignaciones',
        fila: a.fila,
        mensaje: `${a.puesto}: ya tiene titular desde el ${fecha(clash.desde)} (C.I. ${clash.persona.numeroDocumento}); cerrar esa asignación primero`,
      });
    }
  }

  // ── Delegaciones ─────────────────────────────────────────────────────────
  const existingDelegations = await db.delegacion.findMany({
    where: {
      delegante: {
        numeroDocumento: {
          in: planilla.delegaciones.map((d) => d.ciDelegante),
        },
      },
    },
    include: {
      delegante: { select: { numeroDocumento: true } },
      delegado: { select: { numeroDocumento: true } },
    },
  });
  const delegationKey = (a: string, b: string, desde: Date) =>
    `${a}|${b}|${desde.getTime()}`;
  const delegationByKey = new Map(
    existingDelegations.map((d) => [
      delegationKey(
        d.delegante.numeroDocumento ?? '',
        d.delegado.numeroDocumento ?? '',
        d.desde
      ),
      d,
    ])
  );
  for (const d of planilla.delegaciones) {
    const current = delegationByKey.get(
      delegationKey(d.ciDelegante, d.ciDelegado, d.desde)
    );
    const next = { hasta: d.hasta, motivo: d.motivo, documento: d.documento };
    if (!current) resumen.delegaciones.nuevas++;
    else if (changed(current, next)) resumen.delegaciones.cambian++;
    else resumen.delegaciones.iguales++;
  }

  if (!aplicar || errores.length > 0) {
    return { resumen, errores, avisos, aplicado: false };
  }

  // ── Save: all or nothing ─────────────────────────────────────────────────
  const baseRoleId = (
    await db.role.findUnique({ where: { name: 'user' }, select: { id: true } })
  )?.id;
  await db.$transaction(
    async (tx) => {
      const depId = await guardarDependencias(tx, planilla);
      const puestoId = new Map<string, string>();
      for (const p of planilla.puestos) {
        const data = {
          dependenciaId: depId.get(p.dependencia)!,
          tipoVinculoId: vinculoId.get(p.tipoVinculo)!,
          numero: p.numero,
          denominacion: p.denominacion,
          esJefatura: p.esJefatura,
          vigenteDesde: p.vigenteDesde,
          vigenteHasta: p.vigenteHasta,
          observaciones: p.observaciones,
        };
        const saved = await tx.puesto.upsert({
          where: { codigo: p.codigo },
          create: { codigo: p.codigo, ...data },
          update: data,
        });
        puestoId.set(p.codigo, saved.id);
      }

      const personaId = new Map<string, string>();
      for (const p of planilla.personas) {
        const userId = crearCuenta.has(p.ci)
          ? (
              await tx.user.create({
                data: {
                  email: p.correo!.toLowerCase(),
                  emailVerified: true,
                  name: nombreCompleto(p),
                  role: 'user',
                  // nucleo's base role, as an invitation gives; the others
                  // come from the post (roles-por-puesto.ts)
                  ...(baseRoleId
                    ? { roles: { create: { roleId: baseRoleId } } }
                    : {}),
                },
              })
            ).id
          : linkUser.get(p.ci);
        const data = { ...personaData(p), ...(userId ? { userId } : {}) };

        const saved = await tx.personalData.upsert({
          where: { numeroDocumento: p.ci },
          create: { numeroDocumento: p.ci, ...data },
          update: data,
        });
        personaId.set(p.ci, saved.id);
      }

      for (const a of planilla.asignaciones) {
        await guardarAsignacion(tx, a, {
          personaId: personaId.get(a.ci)!,
          puestoId: puestoId.get(a.puesto)!,
          movimientoId,
          registradoPorId,
        });
      }

      for (const d of planilla.delegaciones) {
        const ids = {
          delegantePersonaId: personaId.get(d.ciDelegante)!,
          delegadoPersonaId: personaId.get(d.ciDelegado)!,
        };
        const data = {
          hasta: d.hasta,
          motivo: d.motivo,
          documento: d.documento,
        };
        await tx.delegacion.upsert({
          where: {
            delegantePersonaId_delegadoPersonaId_desde: {
              ...ids,
              desde: d.desde,
            },
          },
          create: { ...ids, desde: d.desde, ...data },
          update: data,
        });
      }
    },
    { timeout: 5 * 60 * 1000, maxWait: 30_000 }
  );

  return { resumen, errores, avisos, aplicado: true };
}

type PersonaRow = Planilla['personas'][number];
type PuestoRow = Planilla['puestos'][number];

const nombreCompleto = (p: PersonaRow) =>
  [p.nombre, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ');

/** Today at 00:00 UTC, like the dates read from the spreadsheet */
const hoy = () => new Date(new Date().toISOString().slice(0, 10));

/** Posts each person holds today, by C.I. */
function puestosVigentes(planilla: Planilla) {
  const today = hoy();
  const puestoByCode = new Map(planilla.puestos.map((p) => [p.codigo, p]));
  const vigentes = new Map<string, PuestoRow[]>();
  for (const a of planilla.asignaciones) {
    const puesto = puestoByCode.get(a.puesto);
    if (!puesto || a.desde > today || (a.hasta && a.hasta < today)) continue;
    vigentes.set(a.ci, [...(vigentes.get(a.ci) ?? []), puesto]);
  }
  return vigentes;
}

/**
 * Who gets linked to an existing account (same institutional email) and who
 * gets a new one. A new account (no roles: each system gives its own) is
 * only for a person with a current assignment in the file: whoever left
 * (Hasta already past) gets none. It respects the allowed email domains.
 */
async function planearCuentas(
  db: Client,
  planilla: Planilla,
  {
    personaByCi,
    errores,
    avisos,
  }: {
    personaByCi: Map<string, { userId: string | null }>;
    errores: Issue[];
    avisos: Issue[];
  }
) {
  const correos = planilla.personas.flatMap((p) =>
    p.correo ? [p.correo.toLowerCase()] : []
  );
  const users = await db.user.findMany({
    where: { email: { in: correos, mode: 'insensitive' } },
    select: {
      id: true,
      email: true,
      personalData: { select: { numeroDocumento: true } },
    },
  });
  const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
  const { allowedDomains } = await getAccessSettings();
  const enPuesto = puestosVigentes(planilla);

  const linkUser = new Map<string, string>(); // ci → user id
  const crearCuenta = new Set<string>(); // ci
  const nuevos = new Set<string>(); // emails of the accounts to create
  for (const p of planilla.personas) {
    if (!p.correo) continue;
    const correo = p.correo.toLowerCase();
    const issue = (mensaje: string) => ({
      hoja: 'Personas',
      fila: p.fila,
      mensaje,
    });
    const user = userByEmail.get(correo);
    if (user) {
      const ci = user.personalData?.numeroDocumento;
      if (user.personalData && ci !== p.ci) {
        errores.push(
          issue(
            `La cuenta ${correo} ya está vinculada a otra persona (C.I. ${ci ?? 'sin C.I.'})`
          )
        );
      } else linkUser.set(p.ci, user.id);
    } else if (personaByCi.get(p.ci)?.userId) {
      // Already linked to an account with another email: left as it is
    } else if (nuevos.has(correo)) {
      errores.push(issue(`El correo ${correo} se repite en otra persona`));
    } else if (!enPuesto.has(p.ci)) {
      avisos.push(
        issue(`Sin puesto vigente: no se crea cuenta para ${correo}`)
      );
    } else if (!isEmailDomainAllowed(correo, allowedDomains)) {
      avisos.push(
        issue(`El dominio de ${correo} no está permitido: no se crea su cuenta`)
      );
    } else {
      crearCuenta.add(p.ci);
      nuevos.add(correo);
    }
  }
  return { linkUser, crearCuenta };
}

/** Dependencies in two passes: rows first, then who each one depends on */
async function guardarDependencias(tx: Tx, planilla: Planilla) {
  const ids = new Map<string, string>();
  for (const d of planilla.dependencias) {
    const data = {
      sigla: d.sigla,
      nombre: d.nombre,
      nivel: d.nivel,
      // Without the column the import leaves the hierarchical level as it is
      ...(d.nivelJerarquico !== undefined && {
        nivelJerarquico: d.nivelJerarquico,
      }),
      orden: d.orden,
      vigenteDesde: d.vigenteDesde,
      vigenteHasta: d.vigenteHasta,
      observaciones: d.observaciones,
    };
    const saved = await tx.dependencia.upsert({
      where: { codigo: d.codigo },
      create: { codigo: d.codigo, ...data },
      update: data,
    });
    ids.set(d.codigo, saved.id);
  }
  for (const d of planilla.dependencias) {
    await tx.dependencia.update({
      where: { codigo: d.codigo },
      data: { padreId: d.padre ? ids.get(d.padre)! : null },
    });
  }
  return ids;
}

/** HR act assumed for a new assignment when the file does not say one */
const MOVIMIENTO_POR_TIPO: Record<AsignacionRow['tipo'], string> = {
  TITULAR: 'DESIGNACION',
  INTERINO: 'INTERINATO',
  ROTACION: 'ROTACION',
  COMISION: 'COMISION',
  SUPLENCIA: 'SUPLENCIA',
};

/** Start and end movement types of the file that the database does not have */
const movimientosInexistentes = (
  asignaciones: AsignacionRow[],
  movimientoId: Map<string, string>
): Issue[] =>
  asignaciones.flatMap((a) =>
    [
      [a.tipoMovimiento, 'Tipo de movimiento'],
      [a.tipoMovimientoFin, 'Tipo de movimiento de fin'],
    ]
      .filter(([codigo]) => codigo && !movimientoId.has(codigo))
      .map(([codigo, campo]) => ({
        hoja: 'Asignaciones',
        fila: a.fila,
        mensaje: `${campo} ${codigo} no existe`,
      }))
  );

/** Day after the last one: when a closed assignment's change takes effect */
const diaSiguiente = (date: Date) =>
  new Date(date.getTime() + 24 * 60 * 60 * 1000);

/**
 * The HR act that ends an assignment, when the row brings "Movimiento de fin".
 * "Hasta" is the last day in the post (inclusive), so the movement takes
 * effect the day after. Returns null when there is nothing to record.
 */
async function crearMovimientoFin(
  tx: Tx,
  a: AsignacionRow,
  {
    personaId,
    movimientoId,
    registradoPorId,
  }: {
    personaId: string;
    movimientoId: Map<string, string>;
    registradoPorId: string | null;
  }
) {
  if (!a.tipoMovimientoFin || !a.hasta) return null;
  const tipoMovimientoId = movimientoId.get(a.tipoMovimientoFin);
  if (!tipoMovimientoId) return null;
  return tx.movimiento.create({
    data: {
      personaId,
      tipoMovimientoId,
      fechaEfectiva: diaSiguiente(a.hasta),
      documento: a.documento,
      observaciones: 'Cargado desde la planilla de RR.HH.',
      registradoPorId,
    },
  });
}

/**
 * A new assignment records the HR acts behind it (start and, when the row
 * says so, end). An existing one takes the end date, type and notes from the
 * file and gets its end movement only if it does not have one yet: importing
 * the same spreadsheet again does not duplicate it.
 */
async function guardarAsignacion(
  tx: Tx,
  a: AsignacionRow,
  {
    personaId,
    puestoId,
    movimientoId,
    registradoPorId,
  }: {
    personaId: string;
    puestoId: string;
    movimientoId: Map<string, string>;
    registradoPorId: string | null;
  }
) {
  const where = {
    personaId_puestoId_desde: { personaId, puestoId, desde: a.desde },
  };
  const existing = await tx.asignacion.findUnique({ where });
  const data = { tipo: a.tipo, hasta: a.hasta, observaciones: a.observaciones };
  if (existing) {
    if (!a.tipoMovimientoFin || existing.movimientoFinId) {
      await tx.asignacion.update({ where, data });
      return;
    }
    const movimientoFin = await crearMovimientoFin(tx, a, {
      personaId,
      movimientoId,
      registradoPorId,
    });
    await tx.asignacion.update({
      where,
      data: { ...data, movimientoFinId: movimientoFin?.id ?? null },
    });
    return;
  }
  const tipoMovimientoId = movimientoId.get(
    a.tipoMovimiento ?? MOVIMIENTO_POR_TIPO[a.tipo]
  );
  const movimiento = tipoMovimientoId
    ? await tx.movimiento.create({
        data: {
          personaId,
          tipoMovimientoId,
          fechaEfectiva: a.desde,
          documento: a.documento,
          observaciones: 'Cargado desde la planilla de RR.HH.',
          registradoPorId,
        },
      })
    : null;
  const movimientoFin = await crearMovimientoFin(tx, a, {
    personaId,
    movimientoId,
    registradoPorId,
  });
  await tx.asignacion.create({
    data: {
      personaId,
      puestoId,
      desde: a.desde,
      ...data,
      movimientoInicioId: movimiento?.id ?? null,
      movimientoFinId: movimientoFin?.id ?? null,
    },
  });
}
