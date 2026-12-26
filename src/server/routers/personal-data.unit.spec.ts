import { call } from '@orpc/server';
import { beforeEach, describe, expect, it } from 'vitest';

import accountRouter from '@/server/routers/account';
import personalDataRouter from '@/server/routers/personal-data';
import {
  mockDb,
  mockUser,
  mockUserPermissions,
} from '@/server/routers/test-utils';

const other = '22222222-2222-4222-8222-222222222222';
const row = (data: object) => ({
  id: '33333333-3333-4333-8333-333333333333',
  userId: mockUser.id,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...data,
});
const own = { nombre: 'Eva', telefono: '700', direccion: 'Calle 1' };
const refused = { code: 'FORBIDDEN', data: { reason: 'document' } };

beforeEach(() => {
  mockDb.personalData.findUnique.mockResolvedValue({ numeroDocumento: '111' });
  mockDb.personalData.upsert.mockResolvedValue(row({}));
  // The base `user` role: it may update personal data
  mockUserPermissions({ personalData: ['read', 'update'] });
  mockDb.user.findUnique.mockResolvedValue({ id: other });
});

const saved = () => mockDb.personalData.upsert.mock.calls.at(-1)?.[0];

describe('the identity document', () => {
  it('is not changed from the own account', async () => {
    await expect(
      call(accountRouter.upsertPersonalData, { ...own, numeroDocumento: '222' })
    ).rejects.toMatchObject(refused);
    expect(mockDb.personalData.upsert).not.toHaveBeenCalled();
  });

  it('is not chosen when creating the own data', async () => {
    mockDb.personalData.findUnique.mockResolvedValue(null);
    await expect(
      call(accountRouter.upsertPersonalData, { ...own, numeroDocumento: '222' })
    ).rejects.toMatchObject(refused);
  });

  it('stays as it is while the rest of the own data is saved', async () => {
    for (const numeroDocumento of ['111', undefined, null]) {
      await call(accountRouter.upsertPersonalData, {
        ...own,
        tipoDocumento: 'PASAPORTE',
        numeroDocumento,
      });
      expect(saved().update).toMatchObject(own);
      expect(saved().update).not.toHaveProperty('numeroDocumento');
      expect(saved().update).not.toHaveProperty('tipoDocumento');
    }
  });

  it('is not changed by the personal data endpoint without HR permission', async () => {
    await expect(
      call(personalDataRouter.upsertByUserId, {
        userId: mockUser.id,
        numeroDocumento: '222',
      })
    ).rejects.toMatchObject(refused);
    expect(mockDb.personalData.upsert).not.toHaveBeenCalled();
  });

  it('is corrected by HR', async () => {
    mockUserPermissions({ persona: ['update'] });
    await call(personalDataRouter.upsertByUserId, {
      userId: other,
      numeroDocumento: '222',
    });
    expect(saved().update).toEqual({ numeroDocumento: '222' });
  });
});

describe("other people's data", () => {
  const read = (userId: string) =>
    call(personalDataRouter.getByUserId, { userId });
  const write = (userId: string) =>
    call(personalDataRouter.upsertByUserId, { userId, telefono: '700' });

  it('is neither seen nor changed with the base role', async () => {
    await expect(read(other)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(write(other)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockDb.personalData.findUnique).not.toHaveBeenCalled();
    expect(mockDb.personalData.upsert).not.toHaveBeenCalled();
  });

  it('is seen, not changed, by who only consults HR', async () => {
    mockUserPermissions({ persona: ['read'] });
    mockDb.personalData.findUnique.mockResolvedValue(row({ userId: other }));
    await expect(read(other)).resolves.toMatchObject({ userId: other });
    await expect(write(other)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('is changed by HR', async () => {
    mockUserPermissions({ persona: ['update'] });
    await call(personalDataRouter.upsertByUserId, {
      userId: other,
      telefono: '700',
    });
    expect(saved().update).toEqual({ telefono: '700' });
  });

  it('the own data needs no permission', async () => {
    mockUserPermissions({});
    mockDb.personalData.findUnique.mockResolvedValue(row({}));
    await expect(read(mockUser.id)).resolves.toMatchObject({
      userId: mockUser.id,
    });
    await write(mockUser.id);
    expect(saved().update).toEqual({ telefono: '700' });
  });
});
