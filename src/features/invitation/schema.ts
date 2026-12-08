/** An invitation to join: pending while it can be accepted, then expired */
export const invitationStatuses = ['pending', 'accepted', 'expired'] as const;
export type InvitationStatus = (typeof invitationStatuses)[number];

/** Columns the invitations list can be sorted by (in the server) */
export const invitationSortKeys = ['email', 'createdAt'] as const;
export type InvitationSortKey = (typeof invitationSortKeys)[number];
