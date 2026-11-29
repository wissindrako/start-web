import {
  createAccessControl,
  Role as BetterAuthRole,
} from 'better-auth/plugins/access';
import { adminAc, defaultStatements } from 'better-auth/plugins/admin/access';
import { z } from 'zod';

import { authClient } from '@/features/auth/client';
import { UserRole } from '@/server/db/generated/client';

const statement = {
  ...defaultStatements,
  account: ['read', 'update'],
  apps: ['app', 'manager'],
  book: ['read', 'create', 'update', 'delete'],
  externalSystem: ['read', 'create', 'update', 'delete'],
  genre: ['read'],
  // Human resources, by Ley 1178 system (docs/movilidad.md): persona = people;
  // organizacion = SOA structure; movilidad = SAP posts, assignments and acts
  movilidad: ['read', 'update'],
  organizacion: ['read', 'update'],
  persona: ['read', 'update'],
  personalData: ['read', 'create', 'update', 'delete'],
  privilege: ['read', 'manage'],
  role: ['read', 'create', 'update', 'delete'],
  systemConfig: ['read', 'update'],
} as const;

const ac = createAccessControl(statement);

const user = ac.newRole({
  account: ['update'],
  apps: ['app'],
  book: ['read'],
  genre: ['read'],
  personalData: ['read', 'update'],
  role: ['read'],
});

const admin = ac.newRole({
  ...adminAc.statements,
  account: ['update'],
  apps: ['app', 'manager'],
  book: ['read', 'create', 'update', 'delete'],
  externalSystem: ['read', 'create', 'update', 'delete'],
  genre: ['read'],
  movilidad: ['read', 'update'],
  organizacion: ['read', 'update'],
  persona: ['read', 'update'],
  personalData: ['read', 'create', 'update', 'delete'],
  privilege: ['read', 'manage'],
  role: ['read', 'create', 'update', 'delete'],
  systemConfig: ['read', 'update'],
});

export const rolesNames = ['admin', 'user'] as const;
export const zRole: () => z.ZodType<Role> = () => z.enum(rolesNames);
export type Role = keyof typeof roles;
const roles = {
  admin,
  user,
} satisfies Record<UserRole, BetterAuthRole>;

export const permissions = {
  ac,
  roles,
};

export type Permission = NonNullable<
  Parameters<typeof authClient.admin.hasPermission>['0']['permissions']
>;
