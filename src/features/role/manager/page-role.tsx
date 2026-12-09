import { getUiState } from '@bearstudio/ui-state';
import { ORPCError } from '@orpc/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { AlertCircleIcon, PencilLineIcon, Trash2Icon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/lib/orpc/client';
import { fileUrl } from '@/lib/storage';
import { useNavigateBack } from '@/hooks/use-navigate-back';

import { BackButton } from '@/components/back-button';
import { PageError } from '@/components/errors/page-error';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ButtonLink } from '@/components/ui/button-link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmResponsiveDrawer } from '@/components/ui/confirm-responsive-drawer';
import { ResponsiveIconButton } from '@/components/ui/responsive-icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';

import { WithPermissions } from '@/features/auth/with-permission';
import { isDeclaredPermission } from '@/features/external-system/declared-permissions';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';

const RoleUsersCard = (props: { roleId: string }) => {
  const { t } = useTranslation(['role']);
  const usersQuery = useQuery(
    orpc.role.getUsersByRoleId.queryOptions({ input: { id: props.roleId } })
  );

  const users = usersQuery.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium">
          {t('role:manager.detail.usersTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {(() => {
          if (usersQuery.isPending) {
            return (
              <div className="flex flex-col gap-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            );
          }
          if (users.length === 0) {
            return (
              <p className="text-sm text-muted-foreground">
                {t('role:manager.detail.noUsers')}
              </p>
            );
          }
          return (
            <div className="flex flex-col divide-y">
              {users.map((user) => (
                <Link
                  key={user.id}
                  to="/manager/users/$id"
                  params={{ id: user.id }}
                  className="flex items-center gap-3 py-2 hover:opacity-75"
                >
                  <Avatar className="size-7">
                    <AvatarImage
                      src={fileUrl(user.imageThumbnail ?? user.image)}
                      alt={user.name ?? ''}
                    />
                    <AvatarFallback variant="boring" name={user.name ?? ''} />
                  </Avatar>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">
                      {user.name || (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {user.email}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          );
        })()}
      </CardContent>
    </Card>
  );
};

export const PageRole = (props: { params: { id: string } }) => {
  const { t } = useTranslation(['role']);
  const queryClient = useQueryClient();
  const { navigateBack } = useNavigateBack();
  const roleQuery = useQuery(
    orpc.role.getById.queryOptions({ input: { id: props.params.id } })
  );

  const ui = getUiState((set) => {
    if (roleQuery.status === 'pending') return set('pending');
    if (
      roleQuery.status === 'error' &&
      roleQuery.error instanceof ORPCError &&
      roleQuery.error.code === 'NOT_FOUND'
    )
      return set('not-found');
    if (roleQuery.status === 'error') return set('error');
    return set('default', { role: roleQuery.data });
  });

  const deleteRole = async () => {
    try {
      await orpc.role.deleteById.call({ id: props.params.id });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: orpc.role.key(),
          type: 'all',
        }),
        queryClient.removeQueries({
          queryKey: orpc.role.getById.key({ input: { id: props.params.id } }),
        }),
      ]);
      toast.success(t('role:manager.detail.deleted'));
      navigateBack();
    } catch {
      toast.error(t('role:manager.detail.deleteError'));
    }
  };

  return (
    <PageLayout>
      <PageLayoutTopBar
        startActions={<BackButton />}
        endActions={
          <>
            <WithPermissions permissions={[{ role: ['delete'] }]}>
              <ConfirmResponsiveDrawer
                onConfirm={() => deleteRole()}
                title={t('role:manager.detail.confirmDeleteTitle', {
                  name: roleQuery.data?.name ?? '--',
                })}
                description={t('role:manager.detail.confirmDeleteDescription')}
                confirmText={t('role:manager.detail.deleteButton.label')}
                confirmVariant="destructive"
              >
                <ResponsiveIconButton
                  variant="ghost"
                  label={t('role:manager.detail.deleteButton.label')}
                  size="sm"
                >
                  <Trash2Icon />
                </ResponsiveIconButton>
              </ConfirmResponsiveDrawer>
            </WithPermissions>
            <ButtonLink
              size="sm"
              variant="secondary"
              to="/manager/roles/$id/update"
              params={{ id: props.params.id }}
            >
              <PencilLineIcon />
              {t('role:manager.detail.editButton.label')}
            </ButtonLink>
          </>
        }
      >
        <PageLayoutTopBarTitle>
          {ui
            .match('pending', () => <Skeleton className="h-4 w-48" />)
            .match(['not-found', 'error'], () => (
              <AlertCircleIcon className="size-4 text-muted-foreground" />
            ))
            .match('default', ({ role }) => <>{role.name}</>)
            .exhaustive()}
        </PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent>
        {ui
          .match('pending', () => <Spinner full />)
          .match('not-found', () => <PageError type="404" />)
          .match('error', () => <PageError type="unknown-server-error" />)
          .match('default', ({ role }) => (
            <div className="flex flex-col gap-4">
              <Card className="py-1">
                <CardContent>
                  <dl className="flex flex-col divide-y text-sm">
                    <div className="flex gap-4 py-3">
                      <dt className="w-32 flex-none font-medium text-muted-foreground">
                        {t('role:common.name.label')}
                      </dt>
                      <dd className="flex-1">{role.name}</dd>
                    </div>
                    {role.description && (
                      <div className="flex gap-4 py-3">
                        <dt className="w-32 flex-none font-medium text-muted-foreground">
                          {t('role:common.description.label')}
                        </dt>
                        <dd className="flex-1">{role.description}</dd>
                      </div>
                    )}
                    <div className="flex gap-4 py-3">
                      <dt className="w-32 flex-none font-medium text-muted-foreground">
                        {t('role:common.users.label')}
                      </dt>
                      <dd className="flex-1">{role._count.userAssignments}</dd>
                    </div>
                    <div className="flex gap-4 py-3">
                      <dt className="w-32 flex-none font-medium text-muted-foreground">
                        {t('role:common.permissions.label')}
                      </dt>
                      <dd className="flex-1">
                        {role.permissions.length === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <RolePermissionList role={role} />
                        )}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
              <RoleUsersCard roleId={role.id} />
            </div>
          ))
          .exhaustive()}
      </PageLayoutContent>
    </PageLayout>
  );
};

// Permissions the system no longer declares are struck through: the role
// keeps them but they grant nothing
const RolePermissionList = (props: {
  role: {
    externalSystem?: { modules: { name: string; actions: string[] }[] } | null;
    permissions: {
      permissionId: string;
      permission: { subject: string; action: string };
    }[];
  };
}) => {
  const { t } = useTranslation(['role']);
  const modules = props.role.externalSystem?.modules;
  const isUndeclared = (p: { subject: string; action: string }) =>
    !!modules && !isDeclaredPermission(modules, p);
  const hasUndeclared = props.role.permissions.some((rp) =>
    isUndeclared(rp.permission)
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {props.role.permissions.map((rp) =>
          isUndeclared(rp.permission) ? (
            <span
              key={rp.permissionId}
              data-undeclared
              title={t('role:common.undeclared.badge')}
              className="rounded-md bg-warning-100 px-2 py-0.5 text-xs font-medium text-warning-800 line-through dark:bg-warning-500/25 dark:text-warning-100"
            >
              {rp.permission.subject}:{rp.permission.action}
            </span>
          ) : (
            <span
              key={rp.permissionId}
              className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium capitalize"
            >
              {rp.permission.subject}:{rp.permission.action}
            </span>
          )
        )}
      </div>
      {hasUndeclared && (
        <p className="text-xs text-warning-700 dark:text-warning-300">
          {t('role:common.undeclared.description')}
        </p>
      )}
    </div>
  );
};
