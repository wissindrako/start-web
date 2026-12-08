import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadDelegaciones } from '@/features/movilidad/manager/page-movilidad-delegaciones';

export const Route = createFileRoute('/manager/movilidad/delegaciones/')({
  component: RouteComponent,
  // Filter, page and sort in the URL: they can be shared and go back
  validateSearch: zodValidator(
    z.object({
      todas: z.boolean().optional().catch(undefined),
      page: z.number().int().min(1).optional().catch(undefined),
      size: zPageSizeParam(),
      sort: z.string().optional().catch(undefined),
    })
  ),
  search: {
    middlewares: [stripSearchParams({ todas: undefined })],
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  return (
    <WithPermissions
      permissions={[{ movilidad: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageMovilidadDelegaciones search={search} />
    </WithPermissions>
  );
}
