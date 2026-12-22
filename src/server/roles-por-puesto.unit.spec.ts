import { describe, expect, it } from 'vitest';

import { cumpleRegla, dia, plano } from '@/server/roles-por-puesto';

const puesto = {
  denominacion: 'Técnico de  Contrataciones',
  dependenciaCodigo: 'UAF-ADM',
};

describe('dia', () => {
  it('is the day in Bolivia until midnight there', () => {
    // 30 December, 23:59 in Bolivia: already the 31st in UTC
    expect(dia(new Date('2026-12-31T03:59:00Z')).toISOString()).toBe(
      '2026-12-30T00:00:00.000Z'
    );
    expect(dia(new Date('2026-12-31T04:00:00Z')).toISOString()).toBe(
      '2026-12-31T00:00:00.000Z'
    );
  });
});

describe('plano', () => {
  it('ignores accents, case and extra spaces', () => {
    expect(plano(' Técnico de  contrataciones ')).toBe(
      'TECNICO DE CONTRATACIONES'
    );
  });
});

describe('cumpleRegla', () => {
  it('an empty rule matches any post', () => {
    expect(
      cumpleRegla({ denominacion: null, dependenciaCodigo: null }, puesto)
    ).toBe(true);
  });

  it('matches the post name without accents or case', () => {
    expect(
      cumpleRegla(
        { denominacion: 'TECNICO DE CONTRATACIONES', dependenciaCodigo: null },
        puesto
      )
    ).toBe(true);
    expect(
      cumpleRegla(
        { denominacion: 'ENCARGADO DE PRESUPUESTOS', dependenciaCodigo: null },
        puesto
      )
    ).toBe(false);
  });

  it('matches the dependency code', () => {
    expect(
      cumpleRegla({ denominacion: null, dependenciaCodigo: 'UAF-ADM' }, puesto)
    ).toBe(true);
    expect(
      cumpleRegla({ denominacion: null, dependenciaCodigo: 'UAF' }, puesto)
    ).toBe(false);
  });

  it('needs every criterion that is set', () => {
    expect(
      cumpleRegla(
        { denominacion: 'Técnico de Contrataciones', dependenciaCodigo: 'UJ' },
        puesto
      )
    ).toBe(false);
  });
});
