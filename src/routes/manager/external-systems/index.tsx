import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

import { PageExternalSystems } from '@/features/external-system/manager/page-external-systems';

export const Route = createFileRoute('/manager/external-systems/')({
  component: RouteComponent,
  // Search, page and sort in the URL: they can be shared and go back
  validateSearch: zodValidator(
    z.object({
      searchTerm: z.string().prefault(''),
      page: z.number().int().min(1).optional().catch(undefined),
      size: zPageSizeParam(),
      sort: z.string().optional().catch(undefined),
    })
  ),
  search: {
    middlewares: [stripSearchParams({ searchTerm: '' })],
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  return <PageExternalSystems search={search} />;
}
