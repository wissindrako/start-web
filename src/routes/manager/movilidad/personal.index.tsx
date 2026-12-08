import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadPersonal } from '@/features/movilidad/manager/page-movilidad-personal';
import { zPersonalSearch } from '@/features/movilidad/schema';

export const Route = createFileRoute('/manager/movilidad/personal/')({
  component: RouteComponent,
  validateSearch: zodValidator(zPersonalSearch()),
  search: {
    middlewares: [
      stripSearchParams({
        busqueda: undefined,
        dependenciaId: undefined,
        fecha: undefined,
        todos: undefined,
      }),
    ],
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  return (
    <WithPermissions
      permissions={[{ persona: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageMovilidadPersonal search={search} />
    </WithPermissions>
  );
}
