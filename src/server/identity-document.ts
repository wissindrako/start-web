import { ORPCError } from '@orpc/client';

import type { db } from '@/server/db';
import { getEffectivePermissions } from '@/server/permissions';

type Db = typeof db;

/**
 * Who sees (`read`) or corrects (`update`) other people's data and anyone's
 * document: HR and the admin (`persona`). Not `personalData`, which the base
 * role has: with it everyone reached everyone's data.
 */
export const canManagePeople = async (
  prisma: Db,
  userId: string,
  action: 'read' | 'update'
) => {
  const { permissions } = await getEffectivePermissions(prisma, {
    userId,
    systemId: null,
  });
  return permissions.some(
    (permission) =>
      permission.subject === 'persona' && permission.action === action
  );
};

/**
 * Personal data without the identity document (type and number), for who may
 * not change it. Other systems find a person's file by that number, so
 * nobody can give themselves (or another person) a different one: a changed
 * number is refused, and the same or none is left as it is.
 */
export const withoutDocument = <
  T extends {
    tipoDocumento?: string | null;
    numeroDocumento?: string | null;
  },
>(
  data: T,
  current: { numeroDocumento: string | null } | null
) => {
  const { tipoDocumento: _type, numeroDocumento, ...rest } = data;
  const number = numeroDocumento?.trim() || null;
  if (number && number !== current?.numeroDocumento) {
    throw new ORPCError('FORBIDDEN', {
      message: 'Only HR can change the identity document',
      data: { reason: 'document' },
    });
  }
  return rest;
};
