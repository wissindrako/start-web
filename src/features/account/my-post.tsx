import { useQuery } from '@tanstack/react-query';

import { orpc } from '@/lib/orpc/client';

// Every person with access to a system has its base role ("X - Acceso"): it
// says nothing next to the others
const isBase = (role: string) => role === 'user' || role.endsWith(' - Acceso');

/** Under the person's name: their post first, and their roles after it */
export const MyPost = () => {
  const post = useQuery(orpc.account.getPost.queryOptions({ input: {} }));
  if (!post.data) return null;
  const { position, roles } = post.data;
  const specific = roles.filter((role) => !isBase(role));
  return (
    <>
      {position && <p className="text-sm">{position}</p>}
      {!!specific.length && (
        <p className="text-xs text-muted-foreground">{specific.join(' · ')}</p>
      )}
    </>
  );
};
