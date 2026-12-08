import { zodResolver } from '@hookform/resolvers/zod';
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
import { t } from 'i18next';
import {
  MailPlusIcon,
  RefreshCwIcon,
  SendIcon,
  Trash2Icon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';

import { orpc } from '@/lib/orpc/client';
import { PAGE_SIZE, parseSortParam, toSortParam } from '@/lib/pagination';

import { BackButton } from '@/components/back-button';
import {
  Form,
  FormField,
  FormFieldController,
  FormFieldHelper,
  FormFieldLabel,
} from '@/components/form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmResponsiveDrawer } from '@/components/ui/confirm-responsive-drawer';
import { pagedColumns, PagedTable } from '@/components/ui/paged-table';
import {
  ResponsiveDrawer,
  ResponsiveDrawerContent,
  ResponsiveDrawerDescription,
  ResponsiveDrawerFooter,
  ResponsiveDrawerHeader,
  ResponsiveDrawerTitle,
} from '@/components/ui/responsive-drawer';
import { ResponsiveIconButton } from '@/components/ui/responsive-icon-button';
import { SearchInput } from '@/components/ui/search-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { useAccessSettings } from '@/features/access-settings/use-access-settings';
import { WithPermissions } from '@/features/auth/with-permission';
import type {
  InvitationSortKey,
  InvitationStatus,
} from '@/features/invitation/schema';
import {
  invitationSortKeys,
  invitationStatuses,
} from '@/features/invitation/schema';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';
import type { Outputs } from '@/server/router';

const STATUS_VARIANT = {
  pending: 'warning',
  accepted: 'positive',
  expired: 'secondary',
} as const;

const useInvalidateInvitations = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: orpc.invitation.key() });
};

// Invitations to join while public sign-up is closed: who was invited,
// with which roles, and whether they already joined
const formatDomains = (domains: string[]) =>
  domains.map((domain) => `@${domain}`).join(', ');

export type InvitationsSearch = {
  searchTerm?: string;
  status?: InvitationStatus;
  page?: number;
  size?: number;
  /** "email" ascending, "-email" descending */
  sort?: string;
};

type Invitation = Outputs['invitation']['getPage']['items'][number];

export const PageInvitations = (props: { search: InvitationsSearch }) => {
  const { t } = useTranslation(['invitation']);
  const router = useRouter();
  const { settings } = useAccessSettings();
  const { search } = props;

  // Any change of filter or sort goes back to the first page
  const setSearch = (patch: Partial<InvitationsSearch>) =>
    router.navigate({
      to: '.',
      search: (prev: InvitationsSearch) => ({
        ...prev,
        page: undefined,
        ...patch,
      }),
      replace: true,
    });

  const sorting = parseSortParam(search.sort, invitationSortKeys);

  // One page at a time, searched, filtered and sorted by the server
  const invitationsQuery = useQuery(
    orpc.invitation.getPage.queryOptions({
      input: {
        searchTerm: search.searchTerm,
        status: search.status,
        page: search.page ?? 1,
        pageSize: search.size ?? PAGE_SIZE,
        sortBy: sorting[0]?.id as InvitationSortKey | undefined,
        sortDesc: sorting[0]?.desc,
      },
      placeholderData: keepPreviousData,
    })
  );

  // Stable columns: TanStack Table rebuilds its models when they change
  const columns = useMemo(() => invitationColumns(t), [t]);

  return (
    <PageLayout>
      <PageLayoutTopBar
        startActions={<BackButton />}
        endActions={
          <>
            <ResponsiveIconButton
              label={t('invitation:list.refresh')}
              variant="ghost"
              size="sm"
              loading={invitationsQuery.isFetching}
              onClick={() => invitationsQuery.refetch()}
            >
              <RefreshCwIcon />
            </ResponsiveIconButton>
            <WithPermissions permissions={[{ user: ['create'] }]}>
              <InviteButton />
            </WithPermissions>
          </>
        }
      >
        <PageLayoutTopBarTitle>
          {t('invitation:list.title')}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {settings.signupEnabled
            ? t('invitation:list.signupOpen')
            : t('invitation:list.signupClosed')}
        </p>
        {/* Search and filter right above the table they act on */}
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            size="sm"
            className="w-full sm:w-72"
            placeholder={t('invitation:list.search')}
            value={search.searchTerm ?? ''}
            onChange={(value) => setSearch({ searchTerm: value ?? '' })}
            // While the next results arrive (the table keeps the last ones)
            loading={invitationsQuery.isPlaceholderData}
          />
          <Select
            value={search.status ?? ''}
            onValueChange={(value) =>
              setSearch({ status: (value || undefined) as InvitationStatus })
            }
          >
            <SelectTrigger size="sm" className="w-44 max-w-full">
              <SelectValue placeholder={t('invitation:list.allStatuses')}>
                {search.status
                  ? t(`invitation:status.${search.status}`)
                  : t('invitation:list.allStatuses')}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">
                {t('invitation:list.allStatuses')}
              </SelectItem>
              {invitationStatuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(`invitation:status.${status}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <PagedTable
          query={invitationsQuery}
          columns={columns}
          page={search.page ?? 1}
          pageSize={search.size ?? PAGE_SIZE}
          sorting={sorting}
          onSortingChange={(next) => setSearch({ sort: toSortParam(next) })}
          onPageChange={(page) =>
            router.navigate({
              to: '.',
              search: (prev: InvitationsSearch) => ({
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
          filtered={!!search.status}
        />
      </PageLayoutContent>
    </PageLayout>
  );
};

/** Columns of the invitations list: the email sorts in the server */
const invitationColumns = (t: TFunction<readonly ['invitation']>) => {
  const column = pagedColumns<Invitation>();
  return column.columns([
    column.accessor((item) => item.email, {
      id: 'email',
      header: t('invitation:list.columns.email'),
      enableSorting: true,
      meta: { className: 'min-w-56' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{row.original.email}</span>
          <span className="text-xs text-muted-foreground">
            {row.original.invitedBy
              ? t('invitation:list.invitedBy', {
                  name: row.original.invitedBy.name,
                  date: dayjs(row.original.createdAt).format('DD/MM/YYYY'),
                })
              : dayjs(row.original.createdAt).format('DD/MM/YYYY')}
          </span>
        </div>
      ),
    }),
    column.display({
      id: 'access',
      header: t('invitation:list.columns.access'),
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant={row.original.system ? 'default' : 'secondary'}>
            {row.original.system
              ? (row.original.system.label ?? row.original.system.name)
              : t('invitation:invite.localSystem')}
          </Badge>
          {row.original.roles.map((role) => (
            <Badge key={role.id} variant="secondary">
              {role.name}
            </Badge>
          ))}
        </div>
      ),
    }),
    column.display({
      id: 'status',
      header: t('invitation:list.columns.status'),
      enableSorting: false,
      meta: { className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <Badge variant={STATUS_VARIANT[row.original.status]}>
            {t(`invitation:status.${row.original.status}`)}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {row.original.status === 'accepted' && row.original.acceptedAt
              ? dayjs(row.original.acceptedAt).format('DD/MM/YYYY')
              : t('invitation:list.expiresAt', {
                  date: dayjs(row.original.expiresAt).format('DD/MM/YYYY'),
                })}
          </span>
        </div>
      ),
    }),
    column.display({
      id: 'actions',
      header: '',
      enableSorting: false,
      meta: { className: 'w-24 whitespace-nowrap' },
      cell: ({ row }) =>
        row.original.status !== 'accepted' ? (
          <WithPermissions permissions={[{ user: ['create'] }]}>
            <div className="relative z-10 flex gap-1">
              <ResendButton id={row.original.id} />
              <RevokeButton id={row.original.id} email={row.original.email} />
            </div>
          </WithPermissions>
        ) : null,
    }),
  ]);
};

// The select needs a value for "this center"
const LOCAL_SYSTEM = 'local';

const zFormFieldsInvitation = () =>
  z
    .object({
      email: z.email(),
      systemId: z.string(),
      roleIds: z.array(z.string()),
    })
    .refine(
      (values) => values.systemId === LOCAL_SYSTEM || values.roleIds.length,
      {
        path: ['roleIds'],
        message: t('invitation:invite.systemRoleRequired'),
      }
    );

type FormFieldsInvitation = z.infer<ReturnType<typeof zFormFieldsInvitation>>;

const InviteButton = () => {
  const { t } = useTranslation(['invitation']);
  const { settings } = useAccessSettings();
  const [isOpen, setIsOpen] = useState(false);
  const invalidate = useInvalidateInvitations();
  const rolesQuery = useQuery(
    orpc.role.getAll.queryOptions({ input: { limit: 100 } })
  );

  const form = useForm<FormFieldsInvitation>({
    resolver: zodResolver(zFormFieldsInvitation()),
    defaultValues: { email: '', systemId: LOCAL_SYSTEM, roleIds: [] },
  });
  const systemId = useWatch({ control: form.control, name: 'systemId' });
  const [existingUserId, setExistingUserId] = useState<string | null>(null);

  const invite = useMutation(
    orpc.invitation.create.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        toast.success(t('invitation:invite.success'));
        setIsOpen(false);
        setExistingUserId(null);
        form.reset();
      },
      onError: (error) => {
        const data =
          error instanceof ORPCError
            ? (error.data as { reason?: string; userId?: string } | undefined)
            : undefined;
        const reason = data?.reason;
        if (reason === 'userExists' || reason === 'pendingInvitation') {
          setExistingUserId(
            reason === 'userExists' ? (data?.userId ?? null) : null
          );
          form.setError('email', {
            message: t(
              reason === 'userExists' && systemId !== LOCAL_SYSTEM
                ? 'invitation:invite.userExistsSystem'
                : `invitation:invite.${reason}`
            ),
          });
          return;
        }
        if (reason === 'emailFailed') {
          toast.error(t('invitation:invite.emailFailed'));
          return;
        }
        if (reason === 'domainNotAllowed') {
          form.setError('email', {
            message: t('invitation:invite.domainNotAllowed', {
              domains: formatDomains(settings.allowedDomains),
            }),
          });
          return;
        }
        if (reason === 'systemRoleRequired') {
          form.setError('roleIds', {
            message: t('invitation:invite.systemRoleRequired'),
          });
          return;
        }
        toast.error(
          error instanceof ORPCError && error.code === 'FORBIDDEN'
            ? t('invitation:invite.forbidden')
            : t('invitation:invite.error')
        );
      },
    })
  );

  const roles = rolesQuery.data?.items ?? [];
  // Systems that have roles to give; this center comes first
  const systems = [
    ...new Map(
      roles
        .filter((role) => role.externalSystem)
        .map((role) => [role.externalSystem!.id, role.externalSystem!])
    ).values(),
  ];
  const systemOptions = [
    { value: LOCAL_SYSTEM, label: t('invitation:invite.localSystem') },
    ...systems.map((system) => ({
      value: system.id,
      label: system.label ?? system.name,
    })),
  ];
  const roleOptions = roles
    .filter((role) =>
      systemId === LOCAL_SYSTEM ? !role.systemId : role.systemId === systemId
    )
    .map((role) => ({ value: role.id, label: role.name }));

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setIsOpen(true)}>
        <MailPlusIcon />
        {t('invitation:invite.button')}
      </Button>
      <ResponsiveDrawer open={isOpen} onOpenChange={setIsOpen}>
        <ResponsiveDrawerContent className="sm:max-w-md">
          <ResponsiveDrawerHeader>
            <ResponsiveDrawerTitle>
              {t('invitation:invite.title')}
            </ResponsiveDrawerTitle>
            <ResponsiveDrawerDescription>
              {t('invitation:invite.description', {
                days: settings.invitationDays,
              })}
            </ResponsiveDrawerDescription>
          </ResponsiveDrawerHeader>
          <Form
            {...form}
            onSubmit={(values) =>
              invite.mutate({
                ...values,
                systemId:
                  values.systemId === LOCAL_SYSTEM ? null : values.systemId,
              })
            }
            className="flex flex-col gap-4 px-4 pb-2 sm:px-6"
          >
            <FormField>
              <FormFieldLabel>{t('invitation:invite.email')}</FormFieldLabel>
              <FormFieldController
                type="text"
                control={form.control}
                name="email"
                placeholder="nombre@empresa.com"
                autoFocus
              />
              {!!settings.allowedDomains.length && !existingUserId && (
                <FormFieldHelper>
                  {t('invitation:invite.allowedDomains', {
                    domains: formatDomains(settings.allowedDomains),
                  })}
                </FormFieldHelper>
              )}
              {existingUserId && (
                <FormFieldHelper>
                  <Link
                    to="/manager/users/$id/update"
                    params={{ id: existingUserId }}
                    className="font-medium underline underline-offset-4"
                  >
                    {t('invitation:invite.openUser')}
                  </Link>
                </FormFieldHelper>
              )}
            </FormField>
            <FormField>
              <FormFieldLabel>{t('invitation:invite.system')}</FormFieldLabel>
              <FormFieldController
                type="select"
                control={form.control}
                name="systemId"
                items={systemOptions}
                onValueChange={() => form.setValue('roleIds', [])}
              />
              <FormFieldHelper>
                {systemId === LOCAL_SYSTEM
                  ? t('invitation:invite.systemLocalHelper')
                  : t('invitation:invite.systemExternalHelper')}
              </FormFieldHelper>
            </FormField>
            <FormField>
              <FormFieldLabel>{t('invitation:invite.roles')}</FormFieldLabel>
              <FormFieldController
                type="checkbox-group"
                control={form.control}
                name="roleIds"
                options={roleOptions}
              />
              <FormFieldHelper>
                {t('invitation:invite.rolesHelper')}
              </FormFieldHelper>
            </FormField>
            <ResponsiveDrawerFooter>
              <Button type="submit" loading={invite.isPending}>
                {t('invitation:invite.submit')}
              </Button>
            </ResponsiveDrawerFooter>
          </Form>
        </ResponsiveDrawerContent>
      </ResponsiveDrawer>
    </>
  );
};

const ResendButton = (props: { id: string }) => {
  const { t } = useTranslation(['invitation']);
  const invalidate = useInvalidateInvitations();
  const resend = useMutation(
    orpc.invitation.resend.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        toast.success(t('invitation:resend.success'));
      },
      onError: (error) => {
        const reason =
          error instanceof ORPCError
            ? (error.data as { reason?: string } | undefined)?.reason
            : undefined;
        if (reason === 'emailFailed') {
          toast.error(t('invitation:resend.emailFailed'));
        } else if (reason === 'domainNotAllowed') {
          toast.error(t('invitation:resend.domainNotAllowed'));
        } else {
          toast.error(t('invitation:invite.error'));
        }
      },
    })
  );
  return (
    <ResponsiveIconButton
      label={t('invitation:resend.button')}
      variant="ghost"
      size="sm"
      loading={resend.isPending}
      onClick={() => resend.mutate({ id: props.id })}
    >
      <SendIcon />
    </ResponsiveIconButton>
  );
};

const RevokeButton = (props: { id: string; email: string }) => {
  const { t } = useTranslation(['invitation']);
  const invalidate = useInvalidateInvitations();
  const revoke = useMutation(
    orpc.invitation.deleteById.mutationOptions({
      onSuccess: async () => {
        await invalidate();
        toast.success(t('invitation:revoke.success'));
      },
      onError: () => toast.error(t('invitation:invite.error')),
    })
  );
  return (
    <ConfirmResponsiveDrawer
      onConfirm={() => revoke.mutate({ id: props.id })}
      title={t('invitation:revoke.confirmTitle', { email: props.email })}
      description={t('invitation:revoke.confirmDescription')}
      confirmText={t('invitation:revoke.button')}
      confirmVariant="destructive"
    >
      <ResponsiveIconButton
        label={t('invitation:revoke.button')}
        variant="ghost"
        size="sm"
      >
        <Trash2Icon />
      </ResponsiveIconButton>
    </ConfirmResponsiveDrawer>
  );
};
