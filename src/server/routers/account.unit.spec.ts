import { call } from '@orpc/server';
import { describe, expect, it, vi } from 'vitest';

import accountRouter from '@/server/routers/account';
import {
  mockDb,
  mockGetSession,
  mockSession,
  mockUser,
  mockUserHasPermission,
} from '@/server/routers/test-utils';

describe('account router', () => {
  describe('submitOnboarding', () => {
    const onboardingInput = { name: 'Test User' };

    it('should succeed for an authenticated user', async () => {
      await expect(
        call(accountRouter.submitOnboarding, onboardingInput)
      ).resolves.toBeUndefined();
    });

    it('should not require any specific permission', async () => {
      await call(accountRouter.submitOnboarding, onboardingInput);

      expect(mockUserHasPermission).not.toHaveBeenCalled();
    });

    it('should throw UNAUTHORIZED when user is not authenticated', async () => {
      mockGetSession.mockResolvedValue(null);

      await expect(
        call(accountRouter.submitOnboarding, onboardingInput)
      ).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    });
  });

  describe('getPost', () => {
    it('gives the post of today and the roles, without any permission', async () => {
      mockGetSession.mockResolvedValue({
        user: { ...mockUser, email: 'eva@uce.test' },
        session: mockSession,
      });
      (mockDb as ExplicitAny).$queryRaw = vi.fn(async () => [
        {
          email: 'eva@uce.test',
          name: 'Eva Ríos',
          position: 'PLANIFICADOR DE MEDIOS',
          unit_code: 'UPCC-PC',
          kind: 'TITULAR',
        },
      ]);
      mockDb.userRoleAssignment.findMany.mockResolvedValue([
        { role: { name: 'SIGECON - Pautas' } },
      ]);
      mockDb.personalData.findUnique.mockResolvedValue(null);

      await expect(call(accountRouter.getPost, {})).resolves.toEqual({
        position: 'PLANIFICADOR DE MEDIOS',
        roles: ['SIGECON - Pautas'],
      });
      expect(mockUserHasPermission).not.toHaveBeenCalled();
    });
  });

  describe('updateInfo', () => {
    const updateInput = { name: 'Updated Name' };

    it('should succeed for an authenticated user', async () => {
      await expect(
        call(accountRouter.updateInfo, updateInput)
      ).resolves.toBeUndefined();
    });

    it('should not require any specific permission', async () => {
      await call(accountRouter.updateInfo, updateInput);

      expect(mockUserHasPermission).not.toHaveBeenCalled();
    });

    it('should throw UNAUTHORIZED when user is not authenticated', async () => {
      mockGetSession.mockResolvedValue(null);

      await expect(
        call(accountRouter.updateInfo, updateInput)
      ).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    });
  });
});
