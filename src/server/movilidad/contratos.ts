/**
 * Contracts of the staff that end (eventuales, consultores): who is left
 * without one, and their next one. A contract is not renewed: the next one is
 * another contract, with its number and its dates, so it is another post
 * (puesto) with its assignment; the previous one stays as it was.
 */
import { ORPCError } from '@orpc/client';

import { pageArgs } from '@/lib/pagination';

import type {
  ContratoEstado,
  ContratoSortKey,
  NuevoContrato,
} from '@/features/movilidad/schema';
import { codigoDeContrato, POR_VENCER_DIAS } from '@/features/movilidad/schema';
import type { db as Db } from '@/server/db';
import { Prisma } from '@/server/db/generated/client';
import {
  accesoHasta,
  diasDePlazo,
  masDias,
  VINCULOS_POR_CONTRATO,
} from '@/server/plazo-acceso';

type Client = typeof Db;

const nombreDe = (p: {
  nombre: string | null;
  primerApellido: string | null;
  segundoApellido: string | null;
}) => [p.nombre, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ');

const fecha = (value: Date) =>
  value.toLocaleDateString('es-BO', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

const personaSelect = {
  id: true,
  nombre: true,
  primerApellido: true,
  segundoApellido: true,
  numeroDocumento: true,
  asignaciones: {
    select: {
      id: true,
      tipo: true,
      desde: true,
      hasta: true,
      movimientoFinId: true,
      puesto: {
        select: {
          codigo: true,
          numero: true,
          denominacion: true,
          tipoVinculo: { select: { codigo: true } },
          dependencia: {
            select: { id: true, codigo: true, sigla: true, nombre: true },
          },
        },
      },
    },
    orderBy: [{ desde: 'desc' as const }],
  },
} satisfies Prisma.PersonalDataSelect;

type Persona = Prisma.PersonalDataGetPayload<{ select: typeof personaSelect }>;

/**
 * The contracts a person is left without: the last ones, ended or ending by
 * `limite`, when nothing follows them and RR.HH. has not registered how they
 * ended. Empty: the person needs no new contract
 */
export const contratosPorReemplazar = <
  A extends {
    tipo: string;
    hasta: Date | null;
    movimientoFinId: string | null;
    puesto: { tipoVinculo: { codigo: string } };
  },
>(
  asignaciones: A[],
  limite: Date
) => {
  // Anything open, or that lasts longer, already follows
  if (asignaciones.some((a) => !a.hasta || a.hasta > limite)) return [];
  const contratos = asignaciones.filter(
    (a) =>
      a.tipo === 'TITULAR' &&
      VINCULOS_POR_CONTRATO.includes(a.puesto.tipoVinculo.codigo)
  );
  const ultimo = Math.max(...asignaciones.map((a) => a.hasta!.getTime()));
  const ultimos = contratos.filter((a) => a.hasta!.getTime() === ultimo);
  return ultimos.every((a) => !a.movimientoFinId) ? ultimos : [];
};

/**
 * People whose contract ended, or ends in the next days, without another one.
 * It compares each person's contracts with each other, so it is sorted and
 * paged in memory (a few hundred people)
 */
export async function listarContratosPagina(
  db: Client,
  input: {
    busqueda?: string;
    dependenciaId?: string;
    estado?: ContratoEstado;
    hoy: Date;
    page: number;
    pageSize: number;
    sortBy?: ContratoSortKey;
    sortDesc?: boolean;
  }
) {
  const words = (input.busqueda ?? '').trim().split(/\s+/).filter(Boolean);
  const limite = masDias(input.hoy, POR_VENCER_DIAS);
  const [personas, dias] = await Promise.all([
    db.personalData.findMany({
      where: {
        AND: words.map((word) => ({
          OR: [
            { nombre: { contains: word, mode: 'insensitive' as const } },
            {
              primerApellido: { contains: word, mode: 'insensitive' as const },
            },
            {
              segundoApellido: { contains: word, mode: 'insensitive' as const },
            },
            { numeroDocumento: { startsWith: word } },
          ],
        })),
        asignaciones: {
          some: { hasta: { lte: limite } },
          none: { OR: [{ hasta: null }, { hasta: { gt: limite } }] },
        },
      },
      select: personaSelect,
    }),
    diasDePlazo(db),
  ]);
  const items = personas
    .flatMap((persona) => {
      const [contrato, ...otros] = contratosPorReemplazar(
        persona.asignaciones,
        limite
      );
      return contrato ? [filaContrato(persona, contrato, otros)] : [];
    })
    .map((item) => {
      const terminado = item.hasta < input.hoy;
      const hastaAcceso = accesoHasta(item.hasta, dias);
      return {
        ...item,
        estado: (terminado ? 'TERMINADO' : 'POR_VENCER') as ContratoEstado,
        accesoHasta:
          terminado && dias && hastaAcceso >= input.hoy ? hastaAcceso : null,
      };
    })
    .filter(
      (item) =>
        (!input.estado || item.estado === input.estado) &&
        (!input.dependenciaId || item.dependencia.id === input.dependenciaId)
    );
  const byName = (a: (typeof items)[number], b: (typeof items)[number]) =>
    a.nombre.localeCompare(b.nombre, 'es') || a.id.localeCompare(b.id);
  const sortBy = input.sortBy ?? 'hasta';
  // The latest to end first, unless another order is asked for
  const descending = input.sortBy ? input.sortDesc : true;
  const sign = descending ? -1 : 1;
  items.sort((a, b) =>
    sortBy === 'nombre'
      ? sign * byName(a, b)
      : sign * (a.hasta.getTime() - b.hasta.getTime()) || byName(a, b)
  );
  const { skip, take } = pageArgs(input);
  return {
    items: items.slice(skip, skip + take),
    total: items.length,
    page: input.page,
    pageSize: input.pageSize,
  };
}

const filaContrato = (
  persona: Persona,
  contrato: Persona['asignaciones'][number],
  otros: Persona['asignaciones']
) => ({
  id: persona.id,
  nombre: nombreDe(persona),
  ci: persona.numeroDocumento,
  numero: contrato.puesto.numero,
  codigo: contrato.puesto.codigo,
  denominacion: contrato.puesto.denominacion,
  dependencia: contrato.puesto.dependencia,
  desde: contrato.desde,
  hasta: contrato.hasta!,
  /** Another contract that ended the same day (RR.HH.'s repeated numbers) */
  otros: otros.map((a) => a.puesto.codigo),
});

const refuse = (message: string) => new ORPCError('BAD_REQUEST', { message });

/** What is wrong with the new contracts, before touching the database */
export const revisarContratos = (
  contratos: NuevoContrato[],
  personas: Pick<Persona, 'id' | 'asignaciones'>[]
) => {
  const problems: { personaId: string; message: string }[] = [];
  const byId = new Map(personas.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const people = new Set<string>();
  for (const { personaId, ...item } of contratos) {
    const add = (message: string) => problems.push({ personaId, message });
    const persona = byId.get(personaId);
    const contratosDe = persona?.asignaciones.filter(
      (a) =>
        a.tipo === 'TITULAR' &&
        VINCULOS_POR_CONTRATO.includes(a.puesto.tipoVinculo.codigo)
    );
    if (!contratosDe?.length) {
      add('No tiene un contrato anterior: se registra con la planilla');
      continue;
    }
    if (people.has(personaId)) add('La persona está dos veces');
    people.add(personaId);
    const codigo = codigoDeContrato(item.numero);
    if (seen.has(codigo)) add(`El contrato ${item.numero} está dos veces`);
    seen.add(codigo);
    if (item.hasta < item.desde) add('Termina antes de empezar');
    const crossed = persona!.asignaciones.find(
      (a) =>
        a.tipo === 'TITULAR' &&
        a.desde.toISOString().slice(0, 10) <= item.hasta &&
        (!a.hasta || a.hasta.toISOString().slice(0, 10) >= item.desde)
    );
    if (crossed) {
      add(
        `Se cruza con ${crossed.puesto.codigo}, ${
          crossed.hasta
            ? `que termina el ${fecha(crossed.hasta)}`
            : 'que no tiene fecha de fin'
        }`
      );
    }
  }
  return problems;
};

/** Registers the next contract of one or several people, all or nothing */
export async function crearContratos(
  db: Client,
  contratos: NuevoContrato[],
  registradoPorId: string
) {
  const [personas, alta, ocupados, dependencias] = await Promise.all([
    db.personalData.findMany({
      where: { id: { in: contratos.map((c) => c.personaId) } },
      select: personaSelect,
    }),
    db.tipoMovimiento.findUnique({ where: { codigo: 'ALTA' } }),
    db.puesto.findMany({
      where: {
        codigo: { in: contratos.map((c) => codigoDeContrato(c.numero)) },
      },
      select: { codigo: true },
    }),
    db.dependencia.findMany({
      where: { id: { in: contratos.map((c) => c.dependenciaId) } },
      select: { id: true },
    }),
  ]);
  if (!alta) throw refuse('Falta el tipo de movimiento «Alta»');
  const taken = new Set(ocupados.map((p) => p.codigo));
  const problems = [
    ...revisarContratos(contratos, personas),
    ...contratos.flatMap((c) => [
      ...(taken.has(codigoDeContrato(c.numero))
        ? [
            {
              personaId: c.personaId,
              message: `El contrato ${c.numero} ya está registrado`,
            },
          ]
        : []),
      ...(dependencias.some((d) => d.id === c.dependenciaId)
        ? []
        : [{ personaId: c.personaId, message: 'Elija la dependencia' }]),
    ]),
  ];
  if (problems.length) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'Revise los contratos marcados',
      data: { problems },
    });
  }
  const byId = new Map(personas.map((p) => [p.id, p]));
  const vinculos = new Map(
    (await db.tipoVinculo.findMany()).map((v) => [v.codigo, v.id])
  );
  try {
    await db.$transaction(async (tx) => {
      for (const c of contratos) {
        const desde = new Date(`${c.desde}T00:00:00Z`);
        const hasta = new Date(`${c.hasta}T00:00:00Z`);
        // The kind of link follows the previous contract
        const vinculo = byId
          .get(c.personaId)!
          .asignaciones.find((a) =>
            VINCULOS_POR_CONTRATO.includes(a.puesto.tipoVinculo.codigo)
          )!.puesto.tipoVinculo.codigo;
        const puesto = await tx.puesto.create({
          data: {
            codigo: codigoDeContrato(c.numero),
            numero: c.numero,
            denominacion: c.denominacion,
            dependenciaId: c.dependenciaId,
            tipoVinculoId: vinculos.get(vinculo)!,
            vigenteDesde: desde,
            vigenteHasta: hasta,
          },
        });
        const movimiento = await tx.movimiento.create({
          data: {
            personaId: c.personaId,
            tipoMovimientoId: alta.id,
            fechaEfectiva: desde,
            documento: `Contrato ${c.numero}`,
            registradoPorId,
          },
        });
        await tx.asignacion.create({
          data: {
            personaId: c.personaId,
            puestoId: puesto.id,
            tipo: 'TITULAR',
            desde,
            hasta,
            movimientoInicioId: movimiento.id,
          },
        });
      }
    });
  } catch (error) {
    // Two people registering the same number at the same time
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw refuse('Uno de esos números de contrato ya está registrado');
    }
    throw error;
  }
  return { creados: contratos.length };
}

/**
 * They do not go on: how their contract ended is registered (Conclusión), so
 * they leave the list and lose the days of access after it
 */
export async function concluirContratos(
  db: Client,
  personaIds: string[],
  hoy: Date,
  registradoPorId: string
) {
  const [personas, conclusion] = await Promise.all([
    db.personalData.findMany({
      where: { id: { in: personaIds } },
      select: personaSelect,
    }),
    db.tipoMovimiento.findUnique({ where: { codigo: 'CONCLUSION' } }),
  ]);
  if (!conclusion) throw refuse('Falta el tipo de movimiento «Conclusión»');
  // Only what already ended: a contract in force ends with a movement
  const terminados = personas.map((p) => ({
    persona: p,
    contratos: contratosPorReemplazar(p.asignaciones, masDias(hoy, -1)),
  }));
  const wrong = terminados.find((item) => !item.contratos.length);
  if (wrong || terminados.length !== personaIds.length) {
    throw refuse(
      wrong
        ? `${nombreDe(wrong.persona)}: su contrato todavía no terminó o ya tiene otro`
        : 'Persona no encontrada'
    );
  }
  await db.$transaction(async (tx) => {
    for (const { persona, contratos } of terminados) {
      const movimiento = await tx.movimiento.create({
        data: {
          personaId: persona.id,
          tipoMovimientoId: conclusion.id,
          fechaEfectiva: masDias(contratos[0]!.hasta!, 1),
          observaciones: 'Terminó su contrato y no continúa',
          registradoPorId,
        },
      });
      await tx.asignacion.updateMany({
        where: { id: { in: contratos.map((a) => a.id) } },
        data: { movimientoFinId: movimiento.id },
      });
    }
  });
  return { concluidos: terminados.length };
}
