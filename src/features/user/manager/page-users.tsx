import { ORPCError } from '@orpc/client';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import {
  BadgeCheckIcon,
  MailIcon,
  PlusIcon,
  RefreshCwIcon,
} from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';
import { fileUrl } from '@/lib/storage';

import { PageError } from '@/components/errors/page-error';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ConfirmResponsiveDrawer } from '@/components/ui/confirm-responsive-drawer';
import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import { ResponsiveIconButton } from '@/components/ui/responsive-icon-button';
import { ResponsiveIconButtonLink } from '@/components/ui/responsive-icon-button-link';
import { SearchInput } from '@/components/ui/search-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { authClient } from '@/features/auth/client';
import { WithPermissions } from '@/features/auth/with-permission';
import { User, UserSortKey, userSortKeys } from '@/features/user/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';

const getDisplayName = (user: User): string => {
  const { nombre, primerApellido, segundoApellido } = user.personalData ?? {};
  const fullName = [nombre, primerApellido, segundoApellido]
    .filter(Boolean)
    .join(' ');
  return fullName || user.name || user.email;
};

export type UsersSearch = {
  searchTerm?: string;
  roleId?: string;
  page?: number;
  size?: number;
  /** "name" ascending, "-name" descending */
  sort?: string;
};

export const PageUsers = (props: { search: UsersSearch }) => {
  const { t } = useTranslation(['user']);
  const router = useRouter();
  const { search } = props;

  // Any change of filter or sort goes back to the first page
  const setSearch = (patch: Partial<UsersSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: UsersSearch) => ({ ...prev, page: undefined, ...patch }),
      replace: true,
    });

  const rolesQuery = useQuery(orpc.role.getAll.queryOptions());
  const roles = rolesQuery.data?.items ?? [];

  const sorting = parseSortParam(search.sort, userSortKeys);

  // One page at a time, searched, filtered and sorted by the server
  const usersQuery = useQuery(
    orpc.user.getPage.queryOptions({
      input: {
        searchTerm: search.searchTerm,
        roleId: search.roleId,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as UserSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => userColumns(t), [t]);

  if (
    usersQuery.status === 'error' &&
    usersQuery.error instanceof ORPCError &&
    usersQuery.error.code === 'FORBIDDEN'
  ) {
    return <PageError type="403" />;
  }

  return (
    <PageLayout>
      <PageLayoutTopBar
        endActions={
          <>
            <ResponsiveIconButton
              label={t('user:manager.list.refreshButton')}
              variant="ghost"
              size="sm"
              loading={usersQuery.isFetching}
              onClick={() => usersQuery.refetch()}
            >
              <RefreshCwIcon />
            </ResponsiveIconButton>
            <ResponsiveIconButtonLink
              label={t('user:manager.list.invitationsButton')}
              variant="ghost"
              size="sm"
              to="/manager/users/invitations"
            >
              <MailIcon />
            </ResponsiveIconButtonLink>
            <ResponsiveIconButtonLink
              label={t('user:manager.list.newButton')}
              variant="secondary"
              size="sm"
              to="/manager/users/new"
            >
              <PlusIcon />
            </ResponsiveIconButtonLink>
          </>
        }
      >
        <PageLayoutTopBarTitle>
          {t('user:manager.list.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3 pb-20">
        {/* Search and filters right above the table they act on */}
        <div className="flex flex-wrap gap-2">
          <SearchInput
            size="sm"
            className="w-full sm:w-72"
            value={search.searchTerm ?? ''}
            onChange={(value) => setSearch({ searchTerm: value ?? '' })}
            // While the next results arrive (the table keeps the last ones)
            loading={usersQuery.isPlaceholderData}
          />
          <Select
            value={search.roleId ?? ''}
            onValueChange={(value) => setSearch({ roleId: value || undefined })}
          >
            <SelectTrigger size="sm" className="w-56 max-w-full">
              <SelectValue placeholder={t('user:manager.list.filterByRole')}>
                {search.roleId
                  ? (roles.find((r) => r.id === search.roleId)?.name ??
                    search.roleId)
                  : undefined}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">
                {t('user:manager.list.allRoles')}
              </SelectItem>
              {roles.map((role) => (
                <SelectItem key={role.id} value={role.id}>
                  {role.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <PagedTable
          query={usersQuery}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => setSearch({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: UsersSearch) => ({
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
          filtered={!!search.roleId}
        />
      </PageLayoutContent>
    </PageLayout>
  );
};

/** Columns of the users list: the sortable ones sort in the server */
const userColumns = (t: TFunction<readonly ['user']>) => {
  const column = pagedColumns<User>();
  return column.columns([
    column.accessor((item) => getDisplayName(item), {
      id: 'name',
      header: t('user:manager.list.columns.name'),
      meta: { className: 'min-w-48' },
      enableSorting: true,
      // The link covers the whole row
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <Avatar>
            <AvatarImage
              src={fileUrl(row.original.imageThumbnail ?? row.original.image)}
              alt={row.original.name ?? ''}
            />
            <AvatarFallback variant="boring" name={row.original.name ?? ''} />
          </Avatar>
          <Link
            to="/manager/users/$id"
            params={{ id: row.original.id }}
            className="font-medium"
          >
            {getDisplayName(row.original)}
            <span className="absolute inset-0" />
          </Link>
        </div>
      ),
    }),
    column.accessor((item) => item.email, {
      id: 'email',
      header: t('user:manager.list.columns.email'),
      meta: { className: 'text-muted-foreground' },
    }),
    column.accessor((item) => item.personalData?.numeroDocumento ?? '—', {
      id: 'document',
      header: t('user:manager.list.columns.document'),
      meta: {
        className: 'whitespace-nowrap text-muted-foreground tabular-nums',
      },
    }),
    column.display({
      id: 'roles',
      header: t('user:manager.list.columns.roles'),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.roles?.map((r) => (
            <Badge key={r.id} variant="secondary" className="text-xs">
              {r.name}
            </Badge>
          ))}
        </div>
      ),
    }),
    column.accessor((item) => item.verifiedAt ?? null, {
      id: 'verified',
      header: t('user:manager.list.columns.status'),
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <Badge variant={row.original.verifiedAt ? 'default' : 'secondary'}>
          {row.original.verifiedAt
            ? t('user:common.verifiedStatus.verifiedAt', {
                time: dayjs(row.original.verifiedAt).fromNow(),
              })
            : t('user:common.verifiedStatus.notVerified')}
        </Badge>
      ),
    }),
    column.display({
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { className: 'w-10' },
      cell: ({ row }) => (
        <WithPermissions permissions={[{ user: ['update'] }]}>
          {/* Above the row link overlay, so the button stays clickable */}
          <div className="relative z-10">
            <VerifyUserButton item={row.original} />
          </div>
        </WithPermissions>
      ),
    }),
  ]);
};

const VerifyUserButton = ({ item }: { item: User }) => {
  const { t } = useTranslation(['user']);
  const queryClient = useQueryClient();
  const session = authClient.useSession();

  const setVerified = useMutation(
    orpc.user.setVerified.mutationOptions({
      onSuccess: async (updatedUser) => {
        await queryClient.invalidateQueries({
          queryKey: orpc.user.key(),
          type: 'all',
        });
        toast.success(
          updatedUser.verifiedAt
            ? t('user:manager.detail.verified')
            : t('user:manager.detail.unverified')
        );
      },
      onError: () => {
        toast.error(t('user:manager.detail.verifyError'));
      },
    })
  );

  if (session.data?.user.id === item.id) return null;

  const userName = item.name ?? item.email;

  return (
    <ConfirmResponsiveDrawer
      onConfirm={() =>
        setVerified.mutate({ id: item.id, verified: !item.verifiedAt })
      }
      title={
        item.verifiedAt
          ? t('user:manager.list.confirmUnverifyTitle', { user: userName })
          : t('user:manager.list.confirmVerifyTitle', { user: userName })
      }
      description={
        item.verifiedAt
          ? t('user:manager.list.confirmUnverifyDescription')
          : t('user:manager.list.confirmVerifyDescription')
      }
      confirmText={
        item.verifiedAt
          ? t('user:manager.detail.unverifyButton')
          : t('user:manager.detail.verifyButton')
      }
    >
      <ResponsiveIconButton
        variant="ghost"
        size="sm"
        label={
          item.verifiedAt
            ? t('user:manager.detail.unverifyButton')
            : t('user:manager.detail.verifyButton')
        }
        loading={setVerified.isPending}
      >
        <BadgeCheckIcon />
      </ResponsiveIconButton>
    </ConfirmResponsiveDrawer>
  );
};
