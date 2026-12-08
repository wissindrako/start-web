import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

import { PageRoles } from '@/features/role/manager/page-roles';
import { zRoleScope } from '@/features/role/schema';

export const Route = createFileRoute('/manager/roles/')({
  component: RouteComponent,
  // Search, filter, page and sort in the URL: they can be shared and go back
  validateSearch: zodValidator(
    z.object({
      searchTerm: z.string().prefault(''),
      scope: zRoleScope().optional().catch(undefined),
      page: z.number().int().min(1).optional().catch(undefined),
      size: zPageSizeParam(),
      sort: z.string().optional().catch(undefined),
    })
  ),
  search: {
    middlewares: [stripSearchParams({ searchTerm: '', scope: undefined })],
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  return <PageRoles search={search} />;
}
