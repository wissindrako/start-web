import { createFileRoute } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { PageError } from '@/components/errors/page-error';

import { WithPermissions } from '@/features/auth/with-permission';
import { PageMovilidadPersona } from '@/features/movilidad/manager/page-movilidad-persona';

export const Route = createFileRoute('/manager/movilidad/personal/$id/')({
  component: RouteComponent,
  validateSearch: zodValidator(z.object({ fecha: z.string().optional() })),
});

function RouteComponent() {
  const { id } = Route.useParams();
  const { fecha } = Route.useSearch();
  return (
    <WithPermissions
      permissions={[{ persona: ['read'] }]}
      fallback={<PageError type="403" />}
    >
      <PageMovilidadPersona id={id} fecha={fecha} />
    </WithPermissions>
  );
}
