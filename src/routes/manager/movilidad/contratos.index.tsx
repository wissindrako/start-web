import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadContratos } from '@/features/movilidad/manager/page-movilidad-contratos';
import { zContratosSearch } from '@/features/movilidad/schema';

export const Route = createFileRoute('/manager/movilidad/contratos/')({
  component: RouteComponent,
  validateSearch: zodValidator(zContratosSearch()),
  search: {
    middlewares: [
      stripSearchParams({
        busqueda: undefined,
        dependenciaId: undefined,
        estado: undefined,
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
      <PageMovilidadContratos search={search} />
    </WithPermissions>
  );
}
