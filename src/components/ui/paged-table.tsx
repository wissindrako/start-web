import { UseQueryResult } from '@tanstack/react-query';
import {
  ColumnDef,
  createColumnHelper,
  functionalUpdate,
  RowData,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  CircleAlertIcon,
  LucideRefreshCw,
  XIcon,
} from 'lucide-react';
import { ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { PAGE_SIZES, pagerItems, Sorting } from '@/lib/pagination';
import { cn } from '@/lib/tailwind/utils';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/**
 * TanStack Table features of a server-paged table: sorting and pagination
 * are state only (manual); the server sorts, filters and cuts the page
 */
export const pagedTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  /** Classes of the header and the cells of a column (width, alignment…) */
  columnMeta: {} as { className?: string },
});
type Features = typeof pagedTableFeatures;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each column has its own value type
export type PagedTableColumn<T extends RowData> = ColumnDef<Features, T, any>;

/** Column helper of a paged table: `pagedColumns<Row>().display({...})` */
export const pagedColumns = <T extends RowData>() =>
  createColumnHelper<Features, T>();

type Page<T> = { items: T[]; total: number };

const noRows: never[] = [];

const sortIcons = { asc: ArrowUpIcon, desc: ArrowDownIcon } as const;
const ariaSort = { asc: 'ascending', desc: 'descending' } as const;

/**
 * A table paged and sorted by the server (src/lib/pagination.ts), one
 * numbered page at a time, over TanStack Table: the columns (sortable ones
 * with `enableSorting`), loading, error and empty states, how many matched,
 * rows per page and the pager ("21–40 of 57", ‹ 1 2 3 … ›). The page, its
 * size and the sort live with the caller (in the URL)
 */
export const PagedTable = <T extends { id: string }>(props: {
  /** Use `placeholderData: keepPreviousData`, so the table does not blink */
  query: UseQueryResult<Page<T>>;
  columns: PagedTableColumn<T>[];
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  sorting: Sorting;
  onSortingChange: (sorting: Sorting) => void;
  /** What was searched, to say how many matched it */
  searchTerm?: string;
  onClearSearch?: () => void;
  /** Some filter is on: an empty table says nothing matched */
  filtered?: boolean;
  empty?: ReactNode;
}) => {
  const { t } = useTranslation(['components']);
  const { query, columns, onPageChange } = props;
  const topRef = useRef<HTMLDivElement>(null);
  const items = query.data?.items ?? (noRows as T[]);
  const total = query.data?.total ?? 0;

  const goTo = (page: number) => {
    onPageChange(page);
    // Back to the first row if the top of the table went out of sight
    const top = topRef.current?.getBoundingClientRect().top;
    if (top !== undefined && top < 0) {
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const pagination = { pageIndex: props.page - 1, pageSize: props.pageSize };
  const table = useTable({
    features: pagedTableFeatures,
    columns,
    data: items,
    getRowId: (row) => row.id,
    rowCount: total,
    manualPagination: true,
    manualSorting: true,
    enableMultiSort: false,
    state: { pagination, sorting: props.sorting },
    onPaginationChange: (updater) => {
      const next = functionalUpdate(updater, pagination);
      if (next.pageSize !== pagination.pageSize) {
        props.onPageSizeChange(next.pageSize);
      } else if (next.pageIndex !== pagination.pageIndex) {
        goTo(next.pageIndex + 1);
      }
    },
    onSortingChange: (updater) =>
      props.onSortingChange(functionalUpdate(updater, props.sorting)),
  });
  const count = Math.max(1, table.getPageCount());

  // A page past the end (rows went away, an old link): go to the last one
  const pastTheEnd =
    query.isSuccess && !items.length && total > 0 && props.page > count;
  useEffect(() => {
    if (pastTheEnd) onPageChange(count);
  }, [pastTheEnd, count, onPageChange]);

  /** A message across the whole table */
  const wide = (content: ReactNode) => (
    <TableRow>
      <TableCell
        colSpan={columns.length}
        className="py-6 text-center text-sm text-muted-foreground"
      >
        {content}
      </TableCell>
    </TableRow>
  );

  const rows = () => {
    if (query.status === 'pending') {
      return [1, 0.75, 0.5].map((opacity) => (
        <TableRow key={opacity} style={{ opacity }}>
          {columns.map((column, index) => (
            <TableCell key={column.id ?? index}>
              <Skeleton className="h-2 w-2/3" />
            </TableCell>
          ))}
        </TableRow>
      ));
    }
    if (query.status === 'error') {
      return wide(
        <span className="flex flex-col items-center gap-1">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <CircleAlertIcon className="size-4 text-muted-foreground" />
            {t('components:datalist.errorTitle')}
          </span>
          <Button variant="ghost" size="sm" onClick={() => query.refetch()}>
            <LucideRefreshCw />
            {t('components:datalist.retry')}
          </Button>
        </span>
      );
    }
    if (!items.length) {
      if (props.searchTerm) {
        return wide(
          t('components:datalist.noResultsTitle', {
            searchTerm: props.searchTerm,
          })
        );
      }
      return wide(
        props.filtered
          ? t('components:datalist.noMatches')
          : (props.empty ?? t('components:datalist.emptyTitle'))
      );
    }
    return table.getRowModel().rows.map((row) => (
      <TableRow
        key={row.id}
        withHover
        className={cn(query.isPlaceholderData && 'opacity-60')}
      >
        {row.getAllCells().map((cell) => (
          <TableCell
            key={cell.id}
            className={cell.column.columnDef.meta?.className}
          >
            <table.FlexRender cell={cell} />
          </TableCell>
        ))}
      </TableRow>
    ));
  };

  const page = props.page;
  const from = (page - 1) * props.pageSize + 1;
  const sizeItems = PAGE_SIZES.map((size) => ({
    value: String(size),
    label: String(size),
  }));

  return (
    <div ref={topRef} className="flex scroll-mt-20 flex-col gap-2">
      {(!!props.searchTerm || props.filtered) && query.isSuccess && (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <span className="flex-1">
            {props.searchTerm
              ? t('components:datalist.results', {
                  count: total,
                  searchTerm: props.searchTerm,
                })
              : t('components:datalist.filteredResults', { count: total })}
          </span>
          {!!props.searchTerm && !!props.onClearSearch && (
            <Button variant="ghost" size="xs" onClick={props.onClearSearch}>
              <XIcon />
              {t('components:datalist.clear')}
            </Button>
          )}
        </div>
      )}
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const { column } = header;
                const sorted = column.getIsSorted();
                const SortIcon = sorted
                  ? sortIcons[sorted]
                  : ChevronsUpDownIcon;
                const content = header.isPlaceholder ? null : (
                  <table.FlexRender header={header} />
                );
                return (
                  <TableHead
                    key={header.id}
                    className={column.columnDef.meta?.className}
                    aria-sort={sorted ? ariaSort[sorted] : undefined}
                  >
                    {!content || !column.getCanSort() ? (
                      content
                    ) : (
                      <button
                        type="button"
                        className="-mx-1 inline-flex items-center gap-1 rounded-sm px-1 py-0.5 hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
                        onClick={column.getToggleSortingHandler()}
                        title={t('components:datalist.sort')}
                      >
                        {content}
                        <SortIcon
                          className={cn(
                            'size-3',
                            !sorted && 'text-muted-foreground/50'
                          )}
                        />
                      </button>
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>{rows()}</TableBody>
      </Table>
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>{t('components:datalist.rowsPerPage')}</span>
            <Select
              items={sizeItems}
              value={String(props.pageSize)}
              onValueChange={(value) => table.setPageSize(Number(value))}
            >
              <SelectTrigger className="w-18" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {sizeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <span className="tabular-nums">
              {t('components:datalist.range', {
                from,
                to: from + items.length - 1,
                total,
              })}
            </span>
          </div>
          {count > 1 && (
            <nav
              className="flex items-center gap-1"
              aria-label={t('components:datalist.pages')}
            >
              <Button
                size="icon-xs"
                variant="ghost"
                disabled={!table.getCanPreviousPage()}
                onClick={() => table.previousPage()}
                aria-label={t('components:datalist.previous')}
              >
                <ChevronLeftIcon />
              </Button>
              {pagerItems(page, count).map((n, index, all) =>
                n === null ? (
                  <span key={`gap-after-${all[index - 1]}`} className="px-1">
                    …
                  </span>
                ) : (
                  <Button
                    key={n}
                    size="xs"
                    variant={n === page ? 'default' : 'ghost'}
                    className="min-w-6 tabular-nums"
                    aria-current={n === page ? 'page' : undefined}
                    onClick={() => n !== page && table.setPageIndex(n - 1)}
                  >
                    {n}
                  </Button>
                )
              )}
              <Button
                size="icon-xs"
                variant="ghost"
                disabled={!table.getCanNextPage()}
                onClick={() => table.nextPage()}
                aria-label={t('components:datalist.next')}
              >
                <ChevronRightIcon />
              </Button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
};
