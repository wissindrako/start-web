import { call } from '@orpc/server';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SERVICE_SCOPES, verifyServiceToken } from '@/server/identity-tokens';
import { dia } from '@/server/movilidad/consultas';
import { puestosEnFecha, puestosEnPlazo } from '@/server/movilidad/externo';
import externalApiRouter from '@/server/routers/external-api';
import { mockDb, mockUser } from '@/server/routers/test-utils';

vi.mock('@tanstack/react-start/server', () => ({
  getRequestHeaders: vi.fn(),
}));
vi.mock('@/server/identity-tokens', async (original) => ({
  ...(await original<typeof import('@/server/identity-tokens')>()),
  verifyServiceToken: vi.fn(),
}));
vi.mock('@/server/movilidad/externo', async (original) => ({
  ...(await original<typeof import('@/server/movilidad/externo')>()),
  puestosEnFecha: vi.fn(),
  puestosEnPlazo: vi.fn(),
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

describe('getPositions', () => {
  const today = dia().toISOString().slice(0, 10);
  const post = (email: string) => ({
    email,
    name: 'Persona',
    position: 'Cargo',
    unitCode: 'U1',
    kind: 'TITULAR' as const,
  });
  const ended = {
    ...post('b@test.com'),
    endedOn: '2026-12-30',
    accessUntil: '2027-01-07',
  };
  const positions = (input: { date?: string; grace?: 'true' }) =>
    call(externalApiRouter.getPositions, {
      date: today,
      emails: 'a@test.com,B@test.com',
      ...input,
    });

  beforeEach(() => {
    token('hr:read');
    mockDb.externalSystem.findUnique.mockResolvedValue({
      id: 's',
      modules: [],
    });
    vi.mocked(puestosEnFecha)
      .mockReset()
      .mockResolvedValue([post('a@test.com')]);
    vi.mocked(puestosEnPlazo).mockReset().mockResolvedValue([ended]);
  });

  it('adds who still has access, asking only for those without a post', async () => {
    const { positions: found } = await positions({ grace: 'true' });
    expect(found).toEqual([post('a@test.com'), ended]);
    expect(vi.mocked(puestosEnPlazo).mock.calls[0]?.[2]).toEqual([
      'B@test.com',
    ]);
  });

  it('gives only the posts in force without `grace`', async () => {
    const { positions: found } = await positions({});
    expect(found).toEqual([post('a@test.com')]);
    expect(puestosEnPlazo).not.toHaveBeenCalled();
  });

  it('ignores `grace` for another day', async () => {
    const { positions: found } = await positions({
      date: '2026-11-01',
      grace: 'true',
    });
    expect(found).toEqual([post('a@test.com')]);
    expect(puestosEnPlazo).not.toHaveBeenCalled();
  });
});
