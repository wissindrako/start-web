import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

/** How a person holds a post */
export const asignacionTipos = [
  'TITULAR',
  'INTERINO',
  'ROTACION',
  'COMISION',
  'SUPLENCIA',
] as const;
export type AsignacionTipo = (typeof asignacionTipos)[number];
export const zTipoAsignacion = () => z.enum(asignacionTipos);

/** A person of the staff list with their posts on the date */
export const zPersonaFila = () =>
  z.object({
    id: z.string(),
    nombre: z.string(),
    ci: z.string().nullable(),
    complemento: z.string().nullable(),
    correo: z.string().nullable(),
    tieneCuenta: z.boolean(),
    asignaciones: z.array(
      z.object({
        id: z.string(),
        tipo: zTipoAsignacion(),
        desde: z.date(),
        hasta: z.date().nullable(),
        puesto: z.object({
          id: z.string(),
          codigo: z.string(),
          denominacion: z.string(),
          esJefatura: z.boolean(),
          numero: z.string().nullable(),
          dependencia: z.object({
            id: z.string(),
            codigo: z.string(),
            sigla: z.string().nullable(),
            nombre: z.string(),
          }),
        }),
      })
    ),
  });

/** Columns the staff list can be sorted by (in the server) */
export const personaSortKeys = ['nombre', 'ci'] as const;
export type PersonaSortKey = (typeof personaSortKeys)[number];

/** Search params of the staff screen (in the URL); bad values are ignored */
export const zPersonalSearch = () =>
  z.object({
    busqueda: z.string().optional().catch(undefined),
    dependenciaId: z.string().optional().catch(undefined),
    // Same format the server takes; anything else is ignored (today)
    fecha: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .catch(undefined),
    todos: z.boolean().optional().catch(undefined),
    page: z.number().int().min(1).optional().catch(undefined),
    size: zPageSizeParam(),
    sort: z.string().optional().catch(undefined),
  });
export type PersonalSearch = z.infer<ReturnType<typeof zPersonalSearch>>;

/** A post of the structure with who holds it on the date */
export const zPuestoFila = () =>
  z.object({
    id: z.string(),
    codigo: z.string(),
    numero: z.string().nullable(),
    denominacion: z.string(),
    esJefatura: z.boolean(),
    vinculo: z.string(),
    vigenteHasta: z.date().nullable(),
    dependencia: z.object({
      id: z.string(),
      codigo: z.string(),
      sigla: z.string().nullable(),
      nombre: z.string(),
      orden: z.number(),
    }),
    ocupantes: z.array(
      z.object({
        personaId: z.string(),
        nombre: z.string(),
        tipo: zTipoAsignacion(),
        hasta: z.date().nullable(),
        /** Account avatar (a storage key), if the person has one */
        imagen: z.string().nullable(),
      })
    ),
  });

/** Columns the posts list can be sorted by (in the server) */
export const puestoSortKeys = [
  'codigo',
  'denominacion',
  'dependencia',
] as const;
export type PuestoSortKey = (typeof puestoSortKeys)[number];

/** A delegation of authority, with both people */
export const zDelegacionFila = () =>
  z.object({
    id: z.string(),
    delegante: z.object({ id: z.string(), nombre: z.string() }),
    delegado: z.object({ id: z.string(), nombre: z.string() }),
    desde: z.date(),
    hasta: z.date().nullable(),
    motivo: z.string().nullable(),
    documento: z.string().nullable(),
    vigente: z.boolean(),
  });

/** Columns the delegations list can be sorted by (in the server) */
export const delegacionSortKeys = ['desde', 'delegante', 'delegado'] as const;
export type DelegacionSortKey = (typeof delegacionSortKeys)[number];

/** A rule that gives a role from the post a person holds */
export const zReglaRolFila = () =>
  z.object({
    id: z.string(),
    rol: z.object({ id: z.string(), nombre: z.string() }),
    sistema: z.string().nullable(),
    denominacion: z.string().nullable(),
    dependenciaCodigo: z.string().nullable(),
    vigenteDesde: z.date(),
    vigenteHasta: z.date().nullable(),
    vigente: z.boolean(),
    observaciones: z.string().nullable(),
    registradoPor: z.string().nullable(),
    personas: z.number().int(),
  });

/** Columns the roles-by-post list can be sorted by (in the server) */
export const reglaRolSortKeys = ['rol', 'desde'] as const;
export type ReglaRolSortKey = (typeof reglaRolSortKeys)[number];

// ─── Contracts that end (eventuales, consultores) ────────────────────────────

/** Days ahead from which a contract shows as about to end */
export const POR_VENCER_DIAS = 30;

export const contratoEstados = ['TERMINADO', 'POR_VENCER'] as const;
export type ContratoEstado = (typeof contratoEstados)[number];

/** A person left without a contract, or about to be */
export const zContratoFila = () =>
  z.object({
    /** The person's */
    id: z.string(),
    nombre: z.string(),
    ci: z.string().nullable(),
    numero: z.string().nullable(),
    codigo: z.string(),
    denominacion: z.string(),
    dependencia: z.object({
      id: z.string(),
      codigo: z.string(),
      sigla: z.string().nullable(),
      nombre: z.string(),
    }),
    desde: z.date(),
    hasta: z.date(),
    otros: z.array(z.string()),
    estado: z.enum(contratoEstados),
    /** Last day with access after the contract; null: none */
    accesoHasta: z.date().nullable(),
  });

/** Columns the contracts list can be sorted by (in the server) */
export const contratoSortKeys = ['nombre', 'hasta'] as const;
export type ContratoSortKey = (typeof contratoSortKeys)[number];

/** Search params of the contracts screen (in the URL); bad values are ignored */
export const zContratosSearch = () =>
  z.object({
    busqueda: z.string().optional().catch(undefined),
    dependenciaId: z.string().optional().catch(undefined),
    estado: z.enum(contratoEstados).optional().catch(undefined),
    page: z.number().int().min(1).optional().catch(undefined),
    size: zPageSizeParam(),
    sort: z.string().optional().catch(undefined),
  });
export type ContratosSearch = z.infer<ReturnType<typeof zContratosSearch>>;

/** Number of a contract as RR.HH. writes it: 011/2027 */
export const zNumeroContrato = () =>
  z
    .string()
    .trim()
    .regex(/^\d{1,4}\/20\d{2}$/);

/** Key of its post, as in RR.HH.'s spreadsheet: 11/2027 → EV-011-2027 */
export const codigoDeContrato = (numero: string) => {
  const [n = '', year = ''] = numero.trim().split('/');
  return `EV-${n.padStart(3, '0')}-${year}`;
};

const zDia = () => z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const zNuevoContrato = () =>
  z.object({
    personaId: z.string().uuid(),
    numero: zNumeroContrato().transform((value) => {
      const [n = '', year = ''] = value.split('/');
      return `${n.padStart(3, '0')}/${year}`;
    }),
    denominacion: z.string().trim().min(1),
    dependenciaId: z.string().uuid(),
    desde: zDia(),
    hasta: zDia(),
  });
export type NuevoContrato = z.infer<ReturnType<typeof zNuevoContrato>>;
