import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router';

import { useMyPermissions } from '@/hooks/use-my-permissions';

import { PageError } from '@/components/errors/page-error';

import { GuardAuthenticated } from '@/features/auth/guard-authenticated';
import { Layout } from '@/layout/app/layout';

export const Route = createFileRoute('/app')({
  component: RouteComponent,
  notFoundComponent: () => <PageError type="404" />,
  errorComponent: () => <PageError type="error-boundary" />,
});

function RouteComponent() {
  const { pathname } = useLocation();
  const { checkPermission } = useMyPermissions();

  // The own profile is for everyone with an account: most only use other
  // systems (SIGECON links here) and have no role in this one
  if (
    pathname.replace(/\/$/, '') === '/app/account' &&
    !checkPermission({ apps: ['app'] })
  ) {
    return (
      <GuardAuthenticated>
        <div className="flex flex-1 flex-col">
          <Outlet />
        </div>
      </GuardAuthenticated>
    );
  }

  return (
    <GuardAuthenticated permissionApps={['app']}>
      <Layout>
        <Outlet />
      </Layout>
    </GuardAuthenticated>
  );
}
