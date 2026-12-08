import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import type { TFunction } from 'i18next';
import { PlusIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';

import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import { ResponsiveIconButtonLink } from '@/components/ui/responsive-icon-button-link';
import { SearchInput } from '@/components/ui/search-input';

import { BookCover } from '@/features/book/book-cover';
import { BookSortKey, bookSortKeys } from '@/features/book/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

export type BooksSearch = {
  searchTerm?: string;
  page?: number;
  size?: number;
  /** "title" ascending, "-title" descending */
  sort?: string;
};

type Book = Outputs['book']['getPage']['items'][number];

export const PageBooks = (props: { search: BooksSearch }) => {
  const { t } = useTranslation(['book']);
  const router = useRouter();
  const { search } = props;

  // Any change of search or sort goes back to the first page
  const setSearch = (patch: Partial<BooksSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: BooksSearch) => ({ ...prev, page: undefined, ...patch }),
      replace: true,
    });

  const sorting = parseSortParam(search.sort, bookSortKeys);

  // One page at a time, searched and sorted by the server
  const booksQuery = useQuery(
    orpc.book.getPage.queryOptions({
      input: {
        searchTerm: search.searchTerm,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as BookSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => bookColumns(t), [t]);

  return (
    <PageLayout>
      <PageLayoutTopBar
        endActions={
          <ResponsiveIconButtonLink
            label={t('book:manager.new.title')}
            variant="secondary"
            size="sm"
            to="/manager/books/new"
          >
            <PlusIcon />
          </ResponsiveIconButtonLink>
        }
      >
        <PageLayoutTopBarTitle>
          {t('book:manager.list.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3 pb-20">
        {/* Search right above the table it acts on */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            size="sm"
            className="w-full sm:w-72"
            value={search.searchTerm ?? ''}
            onChange={(value) => setSearch({ searchTerm: value ?? '' })}
            // While the next results arrive (the table keeps the last ones)
            loading={booksQuery.isPlaceholderData}
          />
        </div>
        <PagedTable
          query={booksQuery}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => setSearch({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: BooksSearch) => ({
                ...prev,
                page: page > 1 ? page : undefined,
              }),
              replace: true,
            })
          }
          onPageSizeChange={(size) =>
            setSearch({ size: size === PAGE_SIZE ? undefined : size })
          }
          searchTerm={search.searchTerm}
          onClearSearch={() => setSearch({ searchTerm: '' })}
        />
      </PageLayoutContent>
    </PageLayout>
  );
};

/** Columns of the books list: title and author sort in the server */
const bookColumns = (t: TFunction<readonly ['book']>) => {
  const column = pagedColumns<Book>();
  return column.columns([
    column.accessor((item) => item.title, {
      id: 'title',
      header: t('book:common.title.label'),
      enableSorting: true,
      meta: { className: 'min-w-64' },
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div aria-hidden className="shrink-0">
            <BookCover book={row.original} variant="tiny" />
          </div>
          {/* The link covers the whole row */}
          <Link
            to="/manager/books/$id"
            params={{ id: row.original.id }}
            className="font-medium"
          >
            {row.original.title}
            <span className="absolute inset-0" />
          </Link>
        </div>
      ),
    }),
    column.accessor((item) => item.author, {
      id: 'author',
      header: t('book:common.author.label'),
      enableSorting: true,
      meta: { className: 'whitespace-nowrap text-muted-foreground' },
    }),
    column.display({
      id: 'genre',
      header: t('book:common.genre.label'),
      enableSorting: false,
      meta: { className: 'whitespace-nowrap text-muted-foreground' },
      cell: ({ row }) => row.original.genre?.name ?? '—',
    }),
    column.display({
      id: 'publisher',
      header: t('book:common.publisher.label'),
      enableSorting: false,
      meta: { className: 'text-muted-foreground' },
      cell: ({ row }) => row.original.publisher ?? '—',
    }),
  ]);
};
