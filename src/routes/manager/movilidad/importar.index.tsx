import { createFileRoute } from '@tanstack/react-router';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadImportar } from '@/features/movilidad/manager/page-movilidad-importar';

export const Route = createFileRoute('/manager/movilidad/importar/')({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <WithPermissions
      permissions={[
        {
          persona: ['update'],
          organizacion: ['update'],
          movilidad: ['update'],
        },
      ]}
      fallback={<PageError type="403" />}
    >
      <PageMovilidadImportar />
    </WithPermissions>
  );
}
