import { z } from 'zod';

import { zu } from '@/lib/zod/zod-utils';

export const zExternalModule = () =>
  z.object({
    id: z.string(),
    systemId: z.string(),
    name: z.string(),
    actions: z.array(z.string()),
    order: z.number(),
  });

export const zExternalSystem = () =>
  z.object({
    id: z.string(),
    name: z.string(),
    label: z.string().nullish(),
    modules: z.array(zExternalModule()),
    // Set once the system publishes its catalog: modules are then read-only
    catalogSyncedAt: z.date().nullish(),
    createdAt: z.date(),
    updatedAt: z.date(),
  });

/** Columns the external systems list can be sorted by (in the server) */
export const externalSystemSortKeys = ['name', 'label'] as const;
export type ExternalSystemSortKey = (typeof externalSystemSortKeys)[number];

export const zExternalSystemWithKey = () =>
  zExternalSystem().extend({ apiKey: z.string() });

export type ExternalSystem = z.infer<ReturnType<typeof zExternalSystem>>;
export type ExternalSystemWithKey = z.infer<
  ReturnType<typeof zExternalSystemWithKey>
>;
export type ExternalModule = z.infer<ReturnType<typeof zExternalModule>>;

export const zFormFieldsExternalModule = () =>
  z.object({
    name: z.string().trim().min(1),
    actions: z.array(z.string()),
    order: z.number().default(0),
  });

export type FormFieldsExternalSystem = z.infer<
  ReturnType<typeof zFormFieldsExternalSystem>
>;
export const zFormFieldsExternalSystem = () =>
  z.object({
    name: zu.fieldText.required({ error: 'Name is required' }),
    label: zu.fieldText.nullish(),
    modules: z.array(zFormFieldsExternalModule()).default([]),
  });
