import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';

import { zPageSizeParam } from '@/lib/pagination';

import { PageInvitations } from '@/features/invitation/manager/page-invitations';
import { invitationStatuses } from '@/features/invitation/schema';

export const Route = createFileRoute('/manager/users/invitations/')({
  component: RouteComponent,
  // Search, filter, page and sort in the URL: they can be shared and go back
  validateSearch: zodValidator(
    z.object({
      searchTerm: z.string().prefault(''),
      status: z.enum(invitationStatuses).optional().catch(undefined),
      page: z.number().int().min(1).optional().catch(undefined),
      size: zPageSizeParam(),
      sort: z.string().optional().catch(undefined),
    })
  ),
  search: {
    middlewares: [stripSearchParams({ searchTerm: '', status: undefined })],
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  return <PageInvitations search={search} />;
}
