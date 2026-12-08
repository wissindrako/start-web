import { z } from 'zod';

/**
 * Hierarchical levels of the organic structure (Bolivian SOA norm), from the
 * top of the chart down. Client-safe: it mirrors the NivelJerarquico enum.
 */
export const NIVELES_JERARQUICOS = [
  'DIRECTIVO',
  'APOYO',
  'CONTROL',
  'EJECUTIVO_ADMINISTRATIVO',
  'EJECUTIVO_SUSTANTIVO',
] as const;

export const zNivelJerarquico = z.enum(NIVELES_JERARQUICOS);
export type NivelJerarquico = z.infer<typeof zNivelJerarquico>;
