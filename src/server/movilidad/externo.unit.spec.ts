import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '@/server/db';
import { bajasEnFecha } from '@/server/movilidad/externo';
import { mockDb } from '@/server/routers/test-utils';

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const gone = (hasta: string, movimientoFinId: string | null) => ({
  correo: null,
  user: { email: 'Ana@test.com' },
  asignaciones: [{ hasta: day(hasta), movimientoFinId }],
});
const ask = () => bajasEnFecha(db, day('2026-12-31'), ['ana@test.com ']);

describe('bajasEnFecha', () => {
  beforeEach(() => {
    mockDb.personalData.findMany.mockReset();
  });

  it('gives the last day of who RR.HH. registered as gone', async () => {
    mockDb.personalData.findMany.mockResolvedValue([gone('2026-12-30', 'mov')]);
    await expect(ask()).resolves.toEqual([
      { email: 'ana@test.com', on: '2026-12-30' },
    ]);
  });

  it('leaves out a contract that only reached its date', async () => {
    mockDb.personalData.findMany.mockResolvedValue([gone('2026-12-30', null)]);
    await expect(ask()).resolves.toEqual([]);
  });

  it('asks only for people with no post now nor later', async () => {
    mockDb.personalData.findMany.mockResolvedValue([]);
    await ask();
    expect(mockDb.personalData.findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        asignaciones: {
          none: {
            OR: [{ hasta: null }, { hasta: { gte: day('2026-12-31') } }],
          },
        },
      },
    });
  });
});
