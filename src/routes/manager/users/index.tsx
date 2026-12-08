import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

import { PageUsers } from '@/features/user/manager/page-users';

export const Route = createFileRoute('/manager/users/')({
  component: RouteComponent,
  // Search, filters, page and sort in the URL: they can be shared and go back
  validateSearch: zodValidator(
    z.object({
      searchTerm: z.string().prefault(''),
      roleId: z.string().optional().catch(undefined),
      page: z.number().int().min(1).optional().catch(undefined),
      size: zPageSizeParam(),
      sort: z.string().optional().catch(undefined),
    })
  ),
  search: {
    middlewares: [stripSearchParams({ searchTerm: '', roleId: undefined })],
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  return <PageUsers search={search} />;
}
