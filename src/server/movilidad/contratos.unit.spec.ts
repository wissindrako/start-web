import { describe, expect, it } from 'vitest';

import { codigoDeContrato, zNuevoContrato } from '@/features/movilidad/schema';
import {
  contratosPorReemplazar,
  revisarContratos,
} from '@/server/movilidad/contratos';

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const ANA = '01a23971-0000-7000-8000-000000000001';
const UNIT = '01a23971-0000-7000-8000-0000000000aa';

const post = (
  desde: string,
  hasta: string | null,
  extra: { vinculo?: string; tipo?: string; fin?: string } = {}
) =>
  ({
    id: `${desde}-${hasta}`,
    tipo: extra.tipo ?? 'TITULAR',
    desde: day(desde),
    hasta: hasta ? day(hasta) : null,
    movimientoFinId: extra.fin ?? null,
    puesto: {
      codigo: `EV-011-${desde.slice(0, 4)}`,
      numero: '011/2026',
      denominacion: 'AUXILIAR',
      tipoVinculo: { codigo: extra.vinculo ?? 'EVENTUAL' },
      dependencia: { id: UNIT, codigo: 'UX', sigla: 'UX', nombre: 'Unidad X' },
    },
  }) as Parameters<typeof revisarContratos>[1][number]['asignaciones'][number];

describe('contratosPorReemplazar', () => {
  const limit = day('2027-01-30');

  it('is the last contract when nothing follows it', () => {
    const last = post('2026-07-01', '2026-12-30');
    expect(
      contratosPorReemplazar([post('2026-01-05', '2026-06-30'), last], limit)
    ).toEqual([last]);
  });

  it('is empty once there is another contract or an open post', () => {
    const last = post('2026-07-01', '2026-12-30');
    expect(
      contratosPorReemplazar([last, post('2027-01-04', '2027-06-30')], limit)
    ).toEqual([]);
    expect(
      contratosPorReemplazar(
        [last, post('2026-08-01', null, { vinculo: 'ITEM' })],
        limit
      )
    ).toEqual([]);
  });

  it('is empty once RR.HH. registered how it ended', () => {
    expect(
      contratosPorReemplazar(
        [post('2026-07-01', '2026-12-30', { fin: 'baja' })],
        limit
      )
    ).toEqual([]);
  });

  it('does not take a planta item as a contract', () => {
    expect(
      contratosPorReemplazar(
        [post('2026-07-01', '2026-12-30', { vinculo: 'ITEM' })],
        limit
      )
    ).toEqual([]);
  });
});

describe('revisarContratos', () => {
  const next = (patch = {}) => ({
    personaId: ANA,
    numero: '025/2027',
    denominacion: 'AUXILIAR',
    dependenciaId: UNIT,
    desde: '2027-01-04',
    hasta: '2027-06-30',
    ...patch,
  });
  const ana = { id: ANA, asignaciones: [post('2026-07-01', '2026-12-30')] };

  it('takes a contract that starts after the previous one', () => {
    expect(revisarContratos([next()], [ana])).toEqual([]);
    expect(revisarContratos([next({ desde: '2026-12-31' })], [ana])).toEqual(
      []
    );
  });

  it('refuses one that starts before the previous one ended', () => {
    const [problem] = revisarContratos([next({ desde: '2026-12-30' })], [ana]);
    expect(problem?.message).toContain('Se cruza con EV-011-2026');
    expect(problem?.message).toContain('30/12/2026');
  });

  it('refuses wrong dates, a repeated number and a repeated person', () => {
    const messages = revisarContratos(
      [next({ hasta: '2027-01-03' }), next()],
      [ana]
    ).map((item) => item.message);
    expect(messages).toEqual([
      'Termina antes de empezar',
      'La persona está dos veces',
      'El contrato 025/2027 está dos veces',
    ]);
  });

  it('refuses somebody who never had a contract', () => {
    const planta = {
      id: ANA,
      asignaciones: [post('2026-01-05', null, { vinculo: 'ITEM' })],
    };
    expect(revisarContratos([next()], [planta])[0]?.message).toContain(
      'No tiene un contrato anterior'
    );
  });
});

describe('contract number', () => {
  it('has three digits, as in the spreadsheet', () => {
    expect(codigoDeContrato('11/2027')).toBe('EV-011-2027');
    expect(
      zNuevoContrato().parse({
        personaId: ANA,
        numero: ' 7/2027 ',
        denominacion: ' AUXILIAR ',
        dependenciaId: UNIT,
        desde: '2027-01-04',
        hasta: '2027-06-30',
      })
    ).toMatchObject({ numero: '007/2027', denominacion: 'AUXILIAR' });
  });
});
