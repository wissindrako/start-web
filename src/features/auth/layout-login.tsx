import { Link } from '@tanstack/react-router';
import { ReactNode } from 'react';

import { Logo } from '@/components/brand/logo';
import { LocalSwitcher } from '@/components/ui/local-switcher';
import { ThemeSwitcher } from '@/components/ui/theme-switcher';

import { useMascotState } from '@/features/auth/mascot';
import { MascotVector } from '@/features/auth/mascot-vector';

import image from './layout-login-image.jpg';

/**
 * Login shell: the nebula image behind, a dark glass card on top.
 * The `dark` scope keeps the card (and every auth page rendered inside it)
 * on the dark tokens whatever theme the rest of the app is using.
 */
export const LayoutLogin = (props: {
  children?: ReactNode;
  footer?: ReactNode;
}) => {
  const mascotState = useMascotState();
  return (
    <div
      className="dark relative flex flex-1 flex-col overflow-hidden bg-neutral-950 pt-safe-top pb-safe-bottom text-neutral-100"
      data-testid="layout-login"
    >
      <img
        src={image}
        alt=""
        className="absolute inset-0 size-full scale-105 object-cover"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-linear-to-tr from-neutral-950 via-neutral-950/70 to-neutral-950/25"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_45%,transparent_5%,rgba(5,8,15,0.82)_100%)]"
      />

      <header className="relative z-10 flex items-center justify-between gap-4 px-5 pt-6 pb-2 md:px-10">
        <Link to="/" className="flex items-center gap-2 font-medium">
          <Logo
            preserveAspectRatio="xMinYMid slice"
            className="size-7 text-neutral-50"
          />
        </Link>
        <div className="flex items-center gap-1">
          <ThemeSwitcher iconOnly />
          <LocalSwitcher iconOnly />
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-10 sm:px-6">
        <div className="relative w-full max-w-[23.5rem]">
          <MascotVector
            state={mascotState}
            className="animate-float-in-space pointer-events-none absolute -top-24 right-0 z-10 size-24 opacity-95 drop-shadow-2xl sm:-right-8 sm:size-28"
          />

          <div className="relative rounded-2xl border border-white/10 bg-neutral-950/60 p-5 shadow-2xl ring-1 ring-white/5 backdrop-blur-xl sm:p-7">
            {props.children}
          </div>

          {!!props.footer && (
            <div className="mt-6 px-1 text-center text-xs text-neutral-400">
              {props.footer}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
