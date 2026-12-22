import { useTranslation } from 'react-i18next';

import { isStorageEnabled } from '@/lib/storage';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { AccountAvatarUpload } from '@/features/account/account-avatar-upload';
import { DisplayPreferences } from '@/features/account/display-preferences';
import { TwoFactorCard } from '@/features/account/two-factor-card';
import { UserCard } from '@/features/account/user-card';
import { BuildInfoDrawer } from '@/features/build-info/build-info-drawer';
import { BuildInfoVersion } from '@/features/build-info/build-info-version';
import {
  PageLayout,
  PageLayoutContent,
  PageLayoutTopBar,
  PageLayoutTopBarTitle,
} from '@/layout/manager/page-layout';

export const PageAccount = () => {
  const { t } = useTranslation(['account']);
  return (
    <PageLayout>
      <PageLayoutTopBar>
        <PageLayoutTopBarTitle>{t('account:title')}</PageLayoutTopBarTitle>
      </PageLayoutTopBar>
      <PageLayoutContent>
        <div className="flex flex-col gap-4">
          <UserCard />
          {isStorageEnabled && (
            <Card>
              <CardHeader>
                <CardTitle>{t('account:avatar.title')}</CardTitle>
              </CardHeader>
              <CardContent>
                <AccountAvatarUpload />
              </CardContent>
            </Card>
          )}
          <TwoFactorCard />
          <DisplayPreferences />
          <BuildInfoDrawer>
            <Button variant="ghost" size="xs" className="opacity-60">
              <BuildInfoVersion />
            </Button>
          </BuildInfoDrawer>
        </div>
      </PageLayoutContent>
    </PageLayout>
  );
};
