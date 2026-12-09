import { createFileRoute } from '@tanstack/react-router';
import { stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageOrganizacionEstructura } from '@/features/organizacion/manager/page-organizacion-estructura';

export const Route = createFileRoute('/manager/organizacion/estructura/')({
  component: RouteComponent,
  validateSearch: zodValidator(
    z.object({
      // Same format the server takes; anything else is ignored (today)
      fecha: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .catch(undefined),
      vista: z.enum(['lista', 'organigrama']).default('lista').catch('lista'),
      // Dependency whose posts open in the side panel
      puestos: z.string().uuid().optional().catch(undefined),
    })
  ),
  search: {
    middlewares: [stripSearchParams({ vista: 'lista', puestos: undefined })],
  },
});

function RouteComponent() {
  const { fecha, vista, puestos } = Route.useSearch();
  return (
    <WithPermissions
      permissions={[{ organizacion: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageOrganizacionEstructura
        fecha={fecha}
        vista={vista}
        puestos={puestos}
      />
    </WithPermissions>
  );
}
