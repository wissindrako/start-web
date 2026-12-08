import { describe, expect, it } from 'vitest';

import { zPersonalSearch } from '@/features/movilidad/schema';

describe('zPersonalSearch', () => {
  it('keeps valid params', () => {
    expect(
      zPersonalSearch().parse({
        busqueda: 'ana',
        fecha: '2026-12-08',
        todos: true,
        page: 2,
        size: 25,
        sort: '-ci',
      })
    ).toEqual({
      busqueda: 'ana',
      fecha: '2026-12-08',
      todos: true,
      page: 2,
      size: 25,
      sort: '-ci',
    });
  });

  it('drops a date that is not YYYY-MM-DD (the list shows today)', () => {
    for (const fecha of ['basura', '08/12/2026', '2026-12-8', 20261208]) {
      expect(zPersonalSearch().parse({ fecha }).fecha).toBeUndefined();
    }
  });

  it('drops bad params instead of failing', () => {
    const search = zPersonalSearch().parse({
      todos: 'abc',
      page: 0,
      size: 7,
      sort: 5,
      busqueda: ['a'],
      dependenciaId: {},
    });
    expect(search).toEqual({});
  });
});
