import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import type { TFunction } from 'i18next';
import { PlusIcon } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';

import { Badge } from '@/components/ui/badge';
import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import { ResponsiveIconButtonLink } from '@/components/ui/responsive-icon-button-link';
import { SearchInput } from '@/components/ui/search-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { undeclaredPermissions } from '@/features/external-system/declared-permissions';
import {
  ROLE_SCOPES,
  RoleScope,
  RoleSortKey,
  roleSortKeys,
} from '@/features/role/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

export type RolesSearch = {
  searchTerm?: string;
  scope?: RoleScope;
  page?: number;
  size?: number;
  /** "name" ascending, "-name" descending */
  sort?: string;
};

type Role = Outputs['role']['getPage']['items'][number];

export const PageRoles = (props: { search: RolesSearch }) => {
  const { t } = useTranslation(['role']);
  const router = useRouter();
  const { search } = props;

  // Any change of filter or sort goes back to the first page
  const setSearch = (patch: Partial<RolesSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: RolesSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const sorting = parseSortParam(search.sort, roleSortKeys);

  // One page at a time, searched, filtered and sorted by the server
  const rolesQuery = useQuery(
    orpc.role.getPage.queryOptions({
      input: {
        searchTerm: search.searchTerm,
        scope: search.scope,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as RoleSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => roleColumns(t), [t]);

  return (
    <PageLayout>
      <PageLayoutTopBar
        endActions={
          <ResponsiveIconButtonLink
            label={t('role:manager.new.title')}
            variant="secondary"
            size="sm"
            to="/manager/roles/new"
          >
            <PlusIcon />
          </ResponsiveIconButtonLink>
        }
      >
        <PageLayoutTopBarTitle>
          {t('role:manager.list.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3 pb-20">
        {/* Search and filters right above the table they act on */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            size="sm"
            className="w-full sm:w-72"
            placeholder={t('role:manager.list.search')}
            value={search.searchTerm ?? ''}
            onChange={(value) => setSearch({ searchTerm: value ?? '' })}
            // While the next results arrive (the table keeps the last ones)
            loading={rolesQuery.isPlaceholderData}
          />
          <Select
            value={search.scope ?? ''}
            onValueChange={(value) =>
              setSearch({ scope: (value || undefined) as RoleScope })
            }
          >
            <SelectTrigger size="sm" className="w-44 max-w-full">
              <SelectValue placeholder={t('role:manager.list.allScopes')}>
                {search.scope
                  ? t(`role:scopes.${search.scope}`)
                  : t('role:manager.list.allScopes')}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">
                {t('role:manager.list.allScopes')}
              </SelectItem>
              {ROLE_SCOPES.map((scope) => (
                <SelectItem key={scope} value={scope}>
                  {t(`role:scopes.${scope}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <PagedTable
          query={rolesQuery}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => setSearch({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: RolesSearch) => ({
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
          filtered={!!search.scope}
        />
      </PageLayoutContent>
    </PageLayout>
  );
};

/** Columns of the roles list: name and scope sort in the server */
const roleColumns = (t: TFunction<readonly ['role']>) => {
  const column = pagedColumns<Role>();
  return column.columns([
    column.accessor((item) => item.name, {
      id: 'name',
      header: t('role:manager.list.columns.name'),
      enableSorting: true,
      meta: { className: 'min-w-56' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          {/* The link covers the whole row */}
          <Link
            to="/manager/roles/$id"
            params={{ id: row.original.id }}
            className="font-medium"
          >
            {row.original.name}
            <span className="absolute inset-0" />
          </Link>
          {row.original.description && (
            <span className="text-xs text-muted-foreground">
              {row.original.description}
            </span>
          )}
        </div>
      ),
    }),
    column.accessor((item) => item.scope, {
      id: 'scope',
      header: t('role:manager.list.columns.scope'),
      enableSorting: true,
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <Badge
          variant={row.original.scope === 'local' ? 'secondary' : 'default'}
          className="relative z-10 text-xs"
        >
          {row.original.scope === 'external' && row.original.externalSystem
            ? `${t('role:scopes.external')} · ${
                row.original.externalSystem.label ??
                row.original.externalSystem.name
              }`
            : t(`role:scopes.${row.original.scope}`)}
        </Badge>
      ),
    }),
    column.display({
      id: 'permissions',
      header: t('role:manager.list.columns.permissions'),
      enableSorting: false,
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-muted-foreground">
            {t('role:manager.list.permissionsCount', {
              count: row.original.permissions.length,
            })}
          </span>
          {!!row.original.externalSystem &&
            undeclaredPermissions(
              row.original.externalSystem.modules,
              row.original.permissions.map((rp) => rp.permission)
            ).length > 0 && (
              <Badge variant="warning" className="relative z-10">
                {t('role:common.undeclared.short')}
              </Badge>
            )}
        </div>
      ),
    }),
    column.display({
      id: 'users',
      header: t('role:manager.list.columns.users'),
      enableSorting: false,
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {t('role:manager.list.usersCount', {
            count: row.original._count.userAssignments,
          })}
        </span>
      ),
    }),
  ]);
};
