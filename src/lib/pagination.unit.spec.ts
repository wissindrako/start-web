import { describe, expect, it } from 'vitest';

import {
  pageArgs,
  pageCount,
  pagerItems,
  parseSortParam,
  toSortParam,
} from '@/lib/pagination';

describe('numbered pages', () => {
  it('skips the rows of the pages before', () => {
    expect(pageArgs({ page: 1, pageSize: 20 })).toEqual({ skip: 0, take: 20 });
    expect(pageArgs({ page: 3, pageSize: 20 })).toEqual({ skip: 40, take: 20 });
  });

  it('counts the pages, at least one', () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(20, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });

  it('shows the first, the last and the pages around the current one', () => {
    expect(pagerItems(1, 1)).toEqual([1]);
    expect(pagerItems(1, 4)).toEqual([1, 2, 3, 4]);
    expect(pagerItems(1, 10)).toEqual([1, 2, null, 10]);
    expect(pagerItems(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pagerItems(10, 10)).toEqual([1, null, 9, 10]);
    // A gap of one page shows that page
    expect(pagerItems(4, 10)).toEqual([1, 2, 3, 4, 5, null, 10]);
  });

  it('keeps the sort in the URL as "column" or "-column"', () => {
    const keys = ['number', 'object'];
    expect(parseSortParam('-object', keys)).toEqual([
      { id: 'object', desc: true },
    ]);
    expect(parseSortParam('number', keys)).toEqual([
      { id: 'number', desc: false },
    ]);
    // A column that does not sort is ignored
    expect(parseSortParam('secret', keys)).toEqual([]);
    expect(toSortParam([{ id: 'object', desc: true }])).toBe('-object');
    expect(toSortParam([])).toBeUndefined();
  });
});
