import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadPuestos } from '@/features/movilidad/manager/page-movilidad-puestos';

export const Route = createFileRoute('/manager/movilidad/puestos/')({
  component: RouteComponent,
  // Search, filters, page and sort in the URL: they can be shared and go back
  validateSearch: zodValidator(
    z.object({
      busqueda: z.string().optional().catch(undefined),
      dependenciaId: z.string().optional().catch(undefined),
      // Same format the server takes; anything else is ignored (today)
      fecha: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .catch(undefined),
      vacantes: z.boolean().optional().catch(undefined),
      vista: z.enum(['lista', 'arbol']).default('lista').catch('lista'),
      page: z.number().int().min(1).optional().catch(undefined),
      size: zPageSizeParam(),
      sort: z.string().optional().catch(undefined),
    })
  ),
  search: {
    middlewares: [
      stripSearchParams({
        busqueda: undefined,
        dependenciaId: undefined,
        fecha: undefined,
        vacantes: undefined,
        vista: 'lista',
      }),
    ],
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  return (
    <WithPermissions
      permissions={[{ movilidad: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageMovilidadPuestos search={search} />
    </WithPermissions>
  );
}
