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
