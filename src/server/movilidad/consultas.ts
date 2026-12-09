/**
 * Queries and HR acts of the SAP (Administración de Personal, D.S. 26115):
 * people with their posts on a date, a person's file, posts and delegations,
 * and registering a movement (closes and opens assignments). "On a date" uses
 * the SQL functions of prisma/ddl (asignaciones_en_fecha, jefatura_en_fecha,
 * jefe_inmediato_en_fecha).
 */
import { ORPCError } from '@orpc/client';

import { pageArgs } from '@/lib/pagination';

import type {
  DelegacionSortKey,
  PersonaSortKey,
  PuestoSortKey,
} from '@/features/movilidad/schema';
import type { db as Db } from '@/server/db';
import { Prisma } from '@/server/db/generated/client';
import { listarDependencias } from '@/server/organizacion/consultas';

type Client = typeof Db;

/** Today in Bolivia as a day-only date (what @db.Date columns hold) */
export const hoy = () =>
  new Date(
    `${new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' })}T00:00:00Z`
  );

/** 'YYYY-MM-DD' (or nothing: today) → day-only date */
export const dia = (value?: string | null) =>
  value ? new Date(`${value}T00:00:00Z`) : hoy();

const vigenteEn = (fecha: Date) => ({
  desde: { lte: fecha },
  OR: [{ hasta: null }, { hasta: { gte: fecha } }],
});

const nombreDe = (p: {
  nombre: string | null;
  primerApellido: string | null;
  segundoApellido: string | null;
}) => [p.nombre, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ');

const puestoSelect = {
  id: true,
  codigo: true,
  denominacion: true,
  esJefatura: true,
  numero: true,
  dependencia: {
    select: { id: true, codigo: true, sigla: true, nombre: true },
  },
} as const;

// ─── People ──────────────────────────────────────────────────────────────────

type FiltrosPersonas = {
  busqueda?: string;
  dependenciaId?: string;
  fecha: Date;
  soloVigentes: boolean;
};

/** Search by words (name, surnames, C.I.) and "with a post on the date" */
const personasWhere = ({
  busqueda,
  dependenciaId,
  fecha,
  soloVigentes,
}: FiltrosPersonas) => {
  const words = (busqueda ?? '').trim().split(/\s+/).filter(Boolean);
  const vigentes = {
    ...vigenteEn(fecha),
    ...(dependenciaId ? { puesto: { dependenciaId } } : {}),
  };
  return {
    AND: words.map((word) => ({
      OR: [
        { nombre: { contains: word, mode: 'insensitive' as const } },
        { primerApellido: { contains: word, mode: 'insensitive' as const } },
        { segundoApellido: { contains: word, mode: 'insensitive' as const } },
        { numeroDocumento: { startsWith: word } },
      ],
    })),
    ...(soloVigentes || dependenciaId
      ? { asignaciones: { some: vigentes } }
      : {}),
  } satisfies Prisma.PersonalDataWhereInput;
};

const personaInclude = (fecha: Date) =>
  ({
    user: { select: { email: true } },
    asignaciones: {
      where: vigenteEn(fecha),
      include: { puesto: { select: puestoSelect } },
      orderBy: { desde: 'asc' },
    },
  }) satisfies Prisma.PersonalDataInclude;

const porNombre = [
  { primerApellido: 'asc' },
  { segundoApellido: 'asc' },
  { nombre: 'asc' },
] as const satisfies Prisma.PersonalDataOrderByWithRelationInput[];

const filaPersona = (
  p: Prisma.PersonalDataGetPayload<{
    include: ReturnType<typeof personaInclude>;
  }>
) => ({
  id: p.id,
  nombre: nombreDe(p),
  ci: p.numeroDocumento,
  complemento: p.complementoDocumento,
  correo: p.user?.email ?? p.correo,
  tieneCuenta: !!p.userId,
  asignaciones: p.asignaciones.map((a) => ({
    id: a.id,
    tipo: a.tipo,
    desde: a.desde,
    hasta: a.hasta,
    puesto: a.puesto,
  })),
});

export async function listarPersonas(db: Client, filtros: FiltrosPersonas) {
  const personas = await db.personalData.findMany({
    where: personasWhere(filtros),
    include: personaInclude(filtros.fecha),
    orderBy: [...porNombre],
    take: 1000,
  });
  return personas.map(filaPersona);
}

/**
 * The same people, a numbered page at a time: sorted by one column (then by
 * name and id, so pages never repeat a row) and counted in all
 */
export async function listarPersonasPagina(
  db: Client,
  {
    page,
    pageSize,
    sortBy,
    sortDesc,
    ...filtros
  }: FiltrosPersonas & {
    page: number;
    pageSize: number;
    sortBy?: PersonaSortKey;
    sortDesc?: boolean;
  }
) {
  const where = personasWhere(filtros);
  const dir = sortDesc ? 'desc' : 'asc';
  const sortOrder = {
    ci: [{ numeroDocumento: dir }],
    nombre: [
      { primerApellido: dir },
      { segundoApellido: dir },
      { nombre: dir },
    ],
  } as const satisfies Record<
    PersonaSortKey,
    Prisma.PersonalDataOrderByWithRelationInput[]
  >;
  const orden = sortBy ? sortOrder[sortBy] : [];
  const [total, personas] = await Promise.all([
    db.personalData.count({ where }),
    db.personalData.findMany({
      where,
      include: personaInclude(filtros.fecha),
      orderBy: [...orden, ...porNombre, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items: personas.map(filaPersona), total, page, pageSize };
}

export async function fichaPersona(db: Client, id: string, fecha: Date) {
  const p = await db.personalData.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, email: true } },
      asignaciones: {
        include: {
          puesto: { select: puestoSelect },
          movimientoInicio: {
            select: {
              documento: true,
              tipoMovimiento: { select: { nombre: true } },
            },
          },
          movimientoFin: {
            select: {
              documento: true,
              tipoMovimiento: { select: { nombre: true } },
            },
          },
        },
        orderBy: [{ desde: 'desc' }],
      },
      movimientos: {
        include: { tipoMovimiento: { select: { codigo: true, nombre: true } } },
        orderBy: [{ fechaEfectiva: 'desc' }, { createdAt: 'desc' }],
      },
      delegacionesDadas: {
        include: { delegado: true },
        orderBy: { desde: 'desc' },
      },
      delegacionesRecibidas: {
        include: { delegante: true },
        orderBy: { desde: 'desc' },
      },
    },
  });
  if (!p) throw new ORPCError('NOT_FOUND');

  const jefes = await db.$queryRaw<
    {
      asignacion_id: string;
      jefe_persona_id: string | null;
      por_delegacion: boolean;
    }[]
  >`SELECT asignacion_id, jefe_persona_id, por_delegacion
    FROM movilidad.jefe_inmediato_en_fecha(${id}::uuid, ${fecha}::date)`;
  const jefeIds = jefes.flatMap((j) =>
    j.jefe_persona_id ? [j.jefe_persona_id] : []
  );
  const jefesData = await db.personalData.findMany({
    where: { id: { in: jefeIds } },
    include: {
      asignaciones: {
        where: { ...vigenteEn(fecha), puesto: { esJefatura: true } },
        include: { puesto: { select: puestoSelect } },
      },
    },
  });
  const jefeById = new Map(jefesData.map((j) => [j.id, j]));

  const vigente = (a: { desde: Date; hasta: Date | null }) =>
    a.desde <= fecha && (!a.hasta || a.hasta >= fecha);

  return {
    id: p.id,
    nombre: nombreDe(p),
    datos: {
      nombre: p.nombre,
      primerApellido: p.primerApellido,
      segundoApellido: p.segundoApellido,
      ci: p.numeroDocumento,
      complemento: p.complementoDocumento,
      fechaNacimiento: p.fechaNacimiento,
      genero: p.genero,
      telefono: p.telefono,
      correo: p.correo,
    },
    cuenta: p.user ? { id: p.user.id, email: p.user.email } : null,
    asignaciones: p.asignaciones.map((a) => {
      const jefe = jefes.find((j) => j.asignacion_id === a.id);
      const jefeData = jefe?.jefe_persona_id
        ? jefeById.get(jefe.jefe_persona_id)
        : undefined;
      return {
        id: a.id,
        tipo: a.tipo,
        desde: a.desde,
        hasta: a.hasta,
        vigente: vigente(a),
        observaciones: a.observaciones,
        puesto: a.puesto,
        inicio: a.movimientoInicio
          ? {
              tipo: a.movimientoInicio.tipoMovimiento.nombre,
              documento: a.movimientoInicio.documento,
            }
          : null,
        fin: a.movimientoFin
          ? {
              tipo: a.movimientoFin.tipoMovimiento.nombre,
              documento: a.movimientoFin.documento,
            }
          : null,
        jefe: jefeData
          ? {
              id: jefeData.id,
              nombre: nombreDe(jefeData),
              puesto: jefeData.asignaciones[0]?.puesto.denominacion ?? null,
              porDelegacion: jefe?.por_delegacion ?? false,
            }
          : null,
      };
    }),
    movimientos: p.movimientos.map((m) => ({
      id: m.id,
      tipo: m.tipoMovimiento.nombre,
      fechaEfectiva: m.fechaEfectiva,
      documento: m.documento,
      observaciones: m.observaciones,
    })),
    delegaciones: [
      ...p.delegacionesDadas.map((d) => ({
        id: d.id,
        sentido: 'dada' as const,
        otraPersona: { id: d.delegado.id, nombre: nombreDe(d.delegado) },
        desde: d.desde,
        hasta: d.hasta,
        motivo: d.motivo,
      })),
      ...p.delegacionesRecibidas.map((d) => ({
        id: d.id,
        sentido: 'recibida' as const,
        otraPersona: { id: d.delegante.id, nombre: nombreDe(d.delegante) },
        desde: d.desde,
        hasta: d.hasta,
        motivo: d.motivo,
      })),
    ],
  };
}

// ─── Posts ───────────────────────────────────────────────────────────────────

type FiltrosPuestos = {
  busqueda?: string;
  dependenciaId?: string;
  fecha: Date;
  soloVacantes: boolean;
};

const puestoInclude = (fecha: Date) =>
  ({
    dependencia: {
      select: {
        id: true,
        codigo: true,
        sigla: true,
        nombre: true,
        orden: true,
      },
    },
    tipoVinculo: { select: { nombre: true } },
    asignaciones: {
      where: vigenteEn(fecha),
      include: {
        persona: {
          include: {
            user: { select: { image: true, imageThumbnail: true } },
          },
        },
      },
      orderBy: { desde: 'asc' },
    },
  }) satisfies Prisma.PuestoInclude;

type PuestoConRelaciones = Prisma.PuestoGetPayload<{
  include: ReturnType<typeof puestoInclude>;
}>;

const filaPuesto = (p: PuestoConRelaciones) => ({
  id: p.id,
  codigo: p.codigo,
  numero: p.numero,
  denominacion: p.denominacion,
  esJefatura: p.esJefatura,
  vinculo: p.tipoVinculo.nombre,
  vigenteHasta: p.vigenteHasta,
  dependencia: p.dependencia,
  ocupantes: p.asignaciones.map((a) => ({
    personaId: a.personaId,
    nombre: nombreDe(a.persona),
    tipo: a.tipo,
    hasta: a.hasta,
    // Account photo (a storage key), when the person has an account
    imagen: a.persona.user?.imageThumbnail ?? a.persona.user?.image ?? null,
  })),
});

/** In force on the date, in a dependency and/or vacant; searched by name or code */
const puestosWhere = ({
  busqueda,
  dependenciaId,
  fecha,
  soloVacantes,
}: FiltrosPuestos) => {
  const words = (busqueda ?? '').trim().split(/\s+/).filter(Boolean);
  return {
    ...(dependenciaId ? { dependenciaId } : {}),
    vigenteDesde: { lte: fecha },
    OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fecha } }],
    ...(soloVacantes ? { asignaciones: { none: vigenteEn(fecha) } } : {}),
    ...(words.length
      ? {
          AND: words.map((word) => ({
            OR: [
              {
                denominacion: {
                  contains: word,
                  mode: 'insensitive' as const,
                },
              },
              { codigo: { contains: word, mode: 'insensitive' as const } },
            ],
          })),
        }
      : {}),
  } satisfies Prisma.PuestoWhereInput;
};

export async function listarPuestos(db: Client, filtros: FiltrosPuestos) {
  const puestos = await db.puesto.findMany({
    where: puestosWhere(filtros),
    include: puestoInclude(filtros.fecha),
  });
  return [...puestos]
    .sort(
      (a, b) =>
        a.dependencia.orden - b.dependencia.orden ||
        Number(b.esJefatura) - Number(a.esJefatura) ||
        a.codigo.localeCompare(b.codigo, 'es', { numeric: true })
    )
    .map(filaPuesto);
}

/**
 * The same posts, a numbered page at a time: sorted by one column and counted
 * in the server, with the business order and the id as a stable tie-break
 */
export async function listarPuestosPagina(
  db: Client,
  {
    page,
    pageSize,
    sortBy,
    sortDesc,
    ...filtros
  }: FiltrosPuestos & {
    page: number;
    pageSize: number;
    sortBy?: PuestoSortKey;
    sortDesc?: boolean;
  }
) {
  const where = puestosWhere(filtros);
  const dir = sortDesc ? 'desc' : 'asc';
  const sortOrder = {
    codigo: [{ codigo: dir }],
    denominacion: [{ denominacion: dir }],
    dependencia: [{ dependencia: { nombre: dir } }],
  } satisfies Record<PuestoSortKey, Prisma.PuestoOrderByWithRelationInput[]>;
  const [total, puestos] = await Promise.all([
    db.puesto.count({ where }),
    db.puesto.findMany({
      where,
      include: puestoInclude(filtros.fecha),
      orderBy: [
        ...(sortBy ? sortOrder[sortBy] : []),
        { dependencia: { orden: 'asc' } },
        { esJefatura: 'desc' },
        { codigo: 'asc' },
        { id: 'asc' },
      ],
      ...pageArgs({ page, pageSize }),
    }),
  ]);
  return { items: puestos.map(filaPuesto), total, page, pageSize };
}

// ─── Movements ───────────────────────────────────────────────────────────────

const unDiaAntes = (fecha: Date) =>
  new Date(fecha.getTime() - 24 * 60 * 60 * 1000);

/**
 * One HR act: records the movement and, in the same transaction, closes the
 * chosen assignments (their last day is the day before the effective date)
 * and opens a new one from that date. One titular per post at a time is
 * enforced by the database; it is reported as a readable error.
 */
export async function registrarMovimiento(
  db: Client,
  input: {
    personaId: string;
    tipoMovimiento: string;
    fecha: Date;
    documento?: string | null;
    observaciones?: string | null;
    cerrar: string[];
    abrir?: {
      puestoId: string;
      tipo: 'TITULAR' | 'INTERINO' | 'ROTACION' | 'COMISION' | 'SUPLENCIA';
      hasta?: Date | null;
    } | null;
  },
  registradoPorId: string
) {
  if (!input.cerrar.length && !input.abrir) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'El movimiento debe cerrar o abrir al menos una asignación',
    });
  }
  if (input.abrir?.hasta && input.abrir.hasta < input.fecha) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'La nueva asignación termina antes de empezar',
    });
  }
  try {
    return await db.$transaction(async (tx) => {
      const tipo = await tx.tipoMovimiento.findUnique({
        where: { codigo: input.tipoMovimiento },
      });
      if (!tipo)
        throw new ORPCError('BAD_REQUEST', {
          message: 'Tipo de movimiento desconocido',
        });
      const movimiento = await tx.movimiento.create({
        data: {
          personaId: input.personaId,
          tipoMovimientoId: tipo.id,
          fechaEfectiva: input.fecha,
          documento: input.documento || null,
          observaciones: input.observaciones || null,
          registradoPorId,
        },
      });
      const hasta = unDiaAntes(input.fecha);
      for (const id of input.cerrar) {
        const a = await tx.asignacion.findUnique({ where: { id } });
        if (a?.personaId !== input.personaId) throw new ORPCError('NOT_FOUND');
        if (hasta < a.desde) {
          throw new ORPCError('BAD_REQUEST', {
            message:
              'Una asignación que se cierra empezó en la fecha del movimiento o después',
          });
        }
        await tx.asignacion.update({
          where: { id },
          data: { hasta, movimientoFinId: movimiento.id },
        });
      }
      if (input.abrir) {
        await tx.asignacion.create({
          data: {
            personaId: input.personaId,
            puestoId: input.abrir.puestoId,
            tipo: input.abrir.tipo,
            desde: input.fecha,
            hasta: input.abrir.hasta ?? null,
            movimientoInicioId: movimiento.id,
          },
        });
      }
      return { id: movimiento.id };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError ||
      error instanceof Prisma.PrismaClientUnknownRequestError
    ) {
      const text = String(error.message);
      if (text.includes('asignacion_titular_unico')) {
        throw new ORPCError('BAD_REQUEST', {
          message:
            'Ese puesto ya tiene titular en esas fechas: primero hay que cerrar esa titularidad',
        });
      }
      if (
        text.includes('asignacion_persona_id_puesto_id_desde_key') ||
        (error as { code?: string }).code === 'P2002'
      ) {
        throw new ORPCError('BAD_REQUEST', {
          message:
            'La persona ya tiene una asignación en ese puesto desde esa fecha',
        });
      }
    }
    throw error;
  }
}

// ─── Delegations ─────────────────────────────────────────────────────────────

const delegacionInclude = {
  delegante: true,
  delegado: true,
} satisfies Prisma.DelegacionInclude;

type DelegacionConPersonas = Prisma.DelegacionGetPayload<{
  include: typeof delegacionInclude;
}>;

const filaDelegacion = (d: DelegacionConPersonas, fecha: Date) => ({
  id: d.id,
  delegante: { id: d.delegante.id, nombre: nombreDe(d.delegante) },
  delegado: { id: d.delegado.id, nombre: nombreDe(d.delegado) },
  desde: d.desde,
  hasta: d.hasta,
  motivo: d.motivo,
  documento: d.documento,
  vigente: d.desde <= fecha && (!d.hasta || d.hasta >= fecha),
});

export async function listarDelegaciones(
  db: Client,
  { fecha, todas }: { fecha: Date; todas: boolean }
) {
  const delegaciones = await db.delegacion.findMany({
    where: todas ? {} : vigenteEn(fecha),
    include: delegacionInclude,
    orderBy: { desde: 'desc' },
    take: 500,
  });
  return delegaciones.map((d) => filaDelegacion(d, fecha));
}

/**
 * The same delegations, a numbered page at a time: sorted by one column and
 * counted in the server, with the start date and the id as a stable tie-break
 */
export async function listarDelegacionesPagina(
  db: Client,
  {
    page,
    pageSize,
    sortBy,
    sortDesc,
    fecha,
    todas,
  }: {
    page: number;
    pageSize: number;
    sortBy?: DelegacionSortKey;
    sortDesc?: boolean;
    fecha: Date;
    todas: boolean;
  }
) {
  const where: Prisma.DelegacionWhereInput = todas ? {} : vigenteEn(fecha);
  const dir = sortDesc ? 'desc' : 'asc';
  const sortOrder = {
    desde: [{ desde: dir }],
    delegante: [
      { delegante: { primerApellido: dir } },
      { delegante: { segundoApellido: dir } },
      { delegante: { nombre: dir } },
    ],
    delegado: [
      { delegado: { primerApellido: dir } },
      { delegado: { segundoApellido: dir } },
      { delegado: { nombre: dir } },
    ],
  } satisfies Record<
    DelegacionSortKey,
    Prisma.DelegacionOrderByWithRelationInput[]
  >;
  const [total, delegaciones] = await Promise.all([
    db.delegacion.count({ where }),
    db.delegacion.findMany({
      where,
      include: delegacionInclude,
      orderBy: [
        ...(sortBy ? sortOrder[sortBy] : []),
        { desde: 'desc' },
        { id: 'asc' },
      ],
      ...pageArgs({ page, pageSize }),
    }),
  ]);
  return {
    items: delegaciones.map((d) => filaDelegacion(d, fecha)),
    total,
    page,
    pageSize,
  };
}

/** Choices for the forms: movement types, posts in force and dependencies */
export async function opcionesMovilidad(db: Client) {
  const fecha = hoy();
  const [tipos, puestos, dependencias] = await Promise.all([
    db.tipoMovimiento.findMany({
      where: { activo: true },
      orderBy: { orden: 'asc' },
    }),
    db.puesto.findMany({
      where: {
        vigenteDesde: { lte: fecha },
        OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: fecha } }],
      },
      select: {
        id: true,
        codigo: true,
        denominacion: true,
        dependencia: { select: { sigla: true, codigo: true } },
      },
      orderBy: { codigo: 'asc' },
    }),
    listarDependencias(db, fecha),
  ]);
  return {
    tiposMovimiento: tipos.map((t) => ({ codigo: t.codigo, nombre: t.nombre })),
    puestos: [...puestos]
      .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))
      .map((p) => ({
        id: p.id,
        codigo: p.codigo,
        denominacion: p.denominacion,
        dependencia: p.dependencia.sigla ?? p.dependencia.codigo,
      })),
    dependencias,
  };
}
