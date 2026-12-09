import { createFileRoute } from '@tanstack/react-router';

import { serveFile } from '@/server/files';

// A stored file (avatar, system logo, book cover) by its key:
// /files/users/<uuid>.png (see src/server/files.ts)
export const Route = createFileRoute('/files/$')({
  server: {
    handlers: {
      GET: ({ request, params }) => serveFile(request, params._splat ?? ''),
      HEAD: ({ request, params }) => serveFile(request, params._splat ?? ''),
    },
  },
});
