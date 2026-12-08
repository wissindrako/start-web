import { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import { parseSortParam, toSortParam } from '@/lib/pagination';

import { pagedColumns, PagedTable } from '@/components/ui/paged-table';

export default {
  title: 'PagedTable',
};

type Row = { id: string; name: string; email: string; amount: number };

const rows: Row[] = Array.from({ length: 57 }, (_, index) => ({
  id: `row-${index + 1}`,
  name: `Person ${index + 1}`,
  email: `person${index + 1}@example.com`,
  amount: (index + 1) * 1250,
}));

const sortKeys = ['name', 'email', 'amount'] as const;

const column = pagedColumns<Row>();
const columns = column.columns([
  column.accessor((row) => row.name, {
    id: 'name',
    header: 'Name',
    cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
  }),
  column.accessor((row) => row.email, {
    id: 'email',
    header: 'Email',
    meta: { className: 'text-muted-foreground' },
  }),
  column.accessor((row) => row.amount, {
    id: 'amount',
    header: 'Amount',
    meta: { className: 'text-right tabular-nums' },
  }),
]);

/** A fake query that sorts and cuts the page in memory, as a server would */
const fakeQuery = (
  page: number,
  pageSize: number,
  sort: string | undefined
): UseQueryResult<{ items: Row[]; total: number }> => {
  const [sorting] = parseSortParam(sort, sortKeys);
  const sorted = [...rows].sort((a, b) => {
    if (!sorting) return 0;
    const left = a[sorting.id as (typeof sortKeys)[number]];
    const right = b[sorting.id as (typeof sortKeys)[number]];
    const order = left === right ? 0 : Number(left > right) * 2 - 1;
    return sorting.desc ? -order : order;
  });
  const items = sorted.slice((page - 1) * pageSize, page * pageSize);
  return {
    status: 'success',
    isSuccess: true,
    isPlaceholderData: false,
    data: { items, total: rows.length },
  } as UseQueryResult<{ items: Row[]; total: number }>;
};

export const Default = () => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sort, setSort] = useState<string | undefined>(undefined);
  return (
    <PagedTable
      query={fakeQuery(page, pageSize, sort)}
      columns={columns}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setPageSize(size);
        setPage(1);
      }}
      sorting={parseSortParam(sort, sortKeys)}
      onSortingChange={(next) => setSort(toSortParam(next))}
    />
  );
};
