import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

import { PageBooks } from '@/features/book/manager/page-books';

export const Route = createFileRoute('/manager/books/')({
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
  return <PageBooks search={search} />;
}
