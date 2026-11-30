import { createFileRoute } from '@tanstack/react-router';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadRoles } from '@/features/movilidad/manager/page-movilidad-roles';

export const Route = createFileRoute('/manager/movilidad/roles/')({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <WithPermissions
      permissions={[{ role: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageMovilidadRoles />
    </WithPermissions>
  );
}
