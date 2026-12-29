import { TerminalIcon } from 'lucide-react';
import { useFormContext } from 'react-hook-form';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

import { envClient } from '@/env/client';
import { AUTH_EMAIL_OTP_MOCKED } from '@/features/auth/config';

/**
 * Development only, and only on this very machine: when the app is served to
 * other devices (network address or tunnel, as the pilot is), the default user
 * and code must not be on screen.
 */
const SHOW_LOGIN_HINTS =
  envClient.VITE_IS_DEMO ||
  (import.meta.env.DEV &&
    ['localhost', '127.0.0.1'].includes(
      new URL(envClient.VITE_BASE_URL).hostname
    ));

export const LoginEmailHint = () => {
  const form = useFormContext();
  const mockedEmail = 'admin@admin.com';

  if (!SHOW_LOGIN_HINTS) {
    return null;
  }

  return (
    <Alert dir="ltr">
      <TerminalIcon className="size-4" />
      <AlertTitle>
        {envClient.VITE_IS_DEMO ? 'Demo mode' : 'Dev mode'}
      </AlertTitle>
      <AlertDescription className="flex flex-wrap text-sm leading-4">
        You can login with{' '}
        <button
          type="button"
          className="cursor-pointer font-medium text-neutral-900 underline underline-offset-4 hover:no-underline dark:text-white"
          onClick={() =>
            form.setValue('email', mockedEmail, {
              shouldValidate: true,
            })
          }
        >
          {mockedEmail}
        </button>
      </AlertDescription>
    </Alert>
  );
};

export const LoginEmailOtpHint = () => {
  const form = useFormContext();

  if (!SHOW_LOGIN_HINTS) {
    return null;
  }

  return (
    <Alert dir="ltr">
      <TerminalIcon className="size-4" />
      <AlertTitle>
        {envClient.VITE_IS_DEMO ? 'Demo mode' : 'Dev mode'}
      </AlertTitle>
      <AlertDescription className="flex text-sm leading-4">
        Use the code{' '}
        <button
          type="button"
          className="cursor-pointer font-medium text-neutral-900 underline underline-offset-4 hover:no-underline dark:text-white"
          onClick={() =>
            form.setValue('otp', AUTH_EMAIL_OTP_MOCKED, {
              shouldValidate: true,
            })
          }
        >
          {AUTH_EMAIL_OTP_MOCKED}
        </button>
      </AlertDescription>
    </Alert>
  );
};
