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

import {
  ExternalSystemSortKey,
  externalSystemSortKeys,
} from '@/features/external-system/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

export type ExternalSystemsSearch = {
  searchTerm?: string;
  page?: number;
  size?: number;
  /** "name" ascending, "-name" descending */
  sort?: string;
};

type ExternalSystem = Outputs['externalSystem']['getPage']['items'][number];

export const PageExternalSystems = (props: {
  search: ExternalSystemsSearch;
}) => {
  const { t } = useTranslation(['external-system']);
  const router = useRouter();
  const { search } = props;

  // Any change of search or sort goes back to the first page
  const setSearch = (patch: Partial<ExternalSystemsSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: ExternalSystemsSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const sorting = parseSortParam(search.sort, externalSystemSortKeys);

  // One page at a time, searched and sorted by the server
  const systemsQuery = useQuery(
    orpc.externalSystem.getPage.queryOptions({
      input: {
        searchTerm: search.searchTerm,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as ExternalSystemSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => systemColumns(t), [t]);

  return (
    <PageLayout>
      <PageLayoutTopBar
        endActions={
          <ResponsiveIconButtonLink
            label={t('external-system:manager.new.title')}
            variant="secondary"
            size="sm"
            to="/manager/external-systems/new"
          >
            <PlusIcon />
          </ResponsiveIconButtonLink>
        }
      >
        <PageLayoutTopBarTitle>
          {t('external-system:manager.list.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3 pb-20">
        {/* Search right above the table it acts on */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            size="sm"
            className="w-full sm:w-72"
            placeholder={t('external-system:manager.list.search')}
            value={search.searchTerm ?? ''}
            onChange={(value) => setSearch({ searchTerm: value ?? '' })}
            // While the next results arrive (the table keeps the last ones)
            loading={systemsQuery.isPlaceholderData}
          />
        </div>
        <PagedTable
          query={systemsQuery}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => setSearch({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: ExternalSystemsSearch) => ({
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

/** Columns of the external systems list: the name sorts in the server */
const systemColumns = (t: TFunction<readonly ['external-system']>) => {
  const column = pagedColumns<ExternalSystem>();
  return column.columns([
    column.accessor((item) => item.name, {
      id: 'name',
      header: t('external-system:manager.list.columns.system'),
      enableSorting: true,
      meta: { className: 'min-w-56' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          {/* The link covers the whole row */}
          <Link
            to="/manager/external-systems/$id/update"
            params={{ id: row.original.id }}
            className="font-medium"
          >
            {row.original.label ?? row.original.name}
            <span className="absolute inset-0" />
          </Link>
          {row.original.label && (
            <span className="text-xs text-muted-foreground">
              {row.original.name}
            </span>
          )}
        </div>
      ),
    }),
    column.display({
      id: 'modules',
      header: t('external-system:manager.list.columns.modules'),
      enableSorting: false,
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {t('external-system:manager.list.modulesCount', {
            count: row.original.modules.length,
          })}
        </span>
      ),
    }),
  ]);
};
