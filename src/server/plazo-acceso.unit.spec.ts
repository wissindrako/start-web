import { describe, expect, it, vi } from 'vitest';

import type { db } from '@/server/db';
import { accesoHasta, contratoEnPlazoWhere } from '@/server/plazo-acceso';
import { rolesPorPuesto } from '@/server/roles-por-puesto';

const day = (value: string) => new Date(`${value}T00:00:00Z`);

describe('contratoEnPlazoWhere', () => {
  it('counts calendar days after the last one of the contract', () => {
    expect(accesoHasta(day('2026-12-30'), 8)).toEqual(day('2027-01-07'));
    // Its last day with access is still in, the next one is not
    const hasta = (hoy: string) => contratoEnPlazoWhere(day(hoy), 8).hasta;
    expect(hasta('2027-01-07').gte).toEqual(day('2026-12-30'));
    expect(hasta('2027-01-08').gte).toEqual(day('2026-12-31'));
  });

  it('leaves out who has a registered end or a post in force', () => {
    const where = contratoEnPlazoWhere(day('2026-12-31'), 8);
    expect(where.movimientoFinId).toBeNull();
    expect(where.persona.asignaciones.none).toBeDefined();
  });
});

describe('rolesPorPuesto', () => {
  const role = { id: 'r1', name: 'SIGECOM - Pautas', systemId: 's1' };
  const post = {
    personaId: 'p1',
    puesto: { denominacion: 'Analista', dependencia: { codigo: 'UX' } },
  };
  /** A person with these posts today and these contracts within the days */
  const client = (
    days: number,
    current: (typeof post)[],
    ended: (typeof post)[]
  ) => {
    const asignaciones = vi
      .fn()
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(ended);
    const prisma = {
      personalData: { findUnique: async () => ({ id: 'p1' }) },
      delegacion: { findMany: async () => [] },
      asignacion: { findMany: asignaciones },
      accessSettings: {
        findFirst: async () => ({ contractGraceDays: days }),
      },
      reglaRol: {
        findMany: async () => [
          { denominacion: 'ANALISTA', dependenciaCodigo: null, role },
        ],
      },
    } as unknown as typeof db;
    return { prisma, asignaciones };
  };

  it('keeps the roles of a contract that just ended while the days last', async () => {
    const { prisma } = client(8, [], [post]);
    expect(await rolesPorPuesto(prisma, 'u1')).toEqual([role]);
  });

  it('gives nothing without days', async () => {
    const { prisma, asignaciones } = client(0, [], [post]);
    expect(await rolesPorPuesto(prisma, 'u1')).toEqual([]);
    expect(asignaciones).toHaveBeenCalledTimes(1);
  });

  it('does not look at ended contracts when there is a post in force', async () => {
    const other = {
      ...post,
      puesto: { ...post.puesto, denominacion: 'Chofer' },
    };
    const { prisma, asignaciones } = client(8, [other], [post]);
    expect(await rolesPorPuesto(prisma, 'u1')).toEqual([]);
    expect(asignaciones).toHaveBeenCalledTimes(1);
  });
});
