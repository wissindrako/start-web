import { createFileRoute } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageOrganizacionEstructura } from '@/features/organizacion/manager/page-organizacion-estructura';

export const Route = createFileRoute('/manager/organizacion/estructura/')({
  component: RouteComponent,
  validateSearch: zodValidator(z.object({ fecha: z.string().optional() })),
});

function RouteComponent() {
  const { fecha } = Route.useSearch();
  return (
    <WithPermissions
      permissions={[{ organizacion: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageOrganizacionEstructura fecha={fecha} />
    </WithPermissions>
  );
}
