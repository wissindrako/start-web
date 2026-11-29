import { createFileRoute } from '@tanstack/react-router';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadDelegaciones } from '@/features/movilidad/manager/page-movilidad-delegaciones';

export const Route = createFileRoute('/manager/movilidad/delegaciones/')({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <WithPermissions
      permissions={[{ movilidad: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageMovilidadDelegaciones />
    </WithPermissions>
  );
}
