import { call } from '@orpc/server';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SERVICE_SCOPES, verifyServiceToken } from '@/server/identity-tokens';
import externalApiRouter from '@/server/routers/external-api';
import { mockDb, mockUser } from '@/server/routers/test-utils';

vi.mock('@tanstack/react-start/server', () => ({
  getRequestHeaders: vi.fn(),
}));
vi.mock('@/server/identity-tokens', async (original) => ({
  ...(await original<typeof import('@/server/identity-tokens')>()),
  verifyServiceToken: vi.fn(),
}));

const headers = (init: Record<string, string>) =>
  vi
    .mocked(getRequestHeaders)
    .mockReturnValue(new Headers(init) as ReturnType<typeof getRequestHeaders>);
const token = (...scopes: string[]) => {
  headers({ authorization: 'Bearer token' });
  vi.mocked(verifyServiceToken).mockResolvedValue({ clientId: 'c', scopes });
};
const read = () =>
  call(externalApiRouter.getUserDocument, { userId: mockUser.id });

describe('getUserDocument', () => {
  beforeEach(() => {
    mockDb.externalSystem.findUnique.mockResolvedValue({
      id: 's',
      modules: [],
    });
    mockDb.personalData.findUnique.mockResolvedValue({
      tipoDocumento: 'CI',
      numeroDocumento: '111',
      complementoDocumento: '1B',
    });
  });

  it('gives the document to the system that has the scope', async () => {
    token('document:read');
    await expect(read()).resolves.toEqual({
      type: 'CI',
      number: '111',
      complement: '1B',
    });
  });

  it('is refused with the scopes every system gets', async () => {
    token(...SERVICE_SCOPES);
    await expect(read()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockDb.personalData.findUnique).not.toHaveBeenCalled();
  });

  it('is refused with the API key', async () => {
    headers({ 'x-api-key': 'key' });
    await expect(read()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockDb.personalData.findUnique).not.toHaveBeenCalled();
  });

  it('gives nulls for an account without a person', async () => {
    token('document:read');
    mockDb.personalData.findUnique.mockResolvedValue(null);
    await expect(read()).resolves.toEqual({
      type: null,
      number: null,
      complement: null,
    });
  });
});
