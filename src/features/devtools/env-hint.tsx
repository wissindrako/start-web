import { envClient } from '@/env/client';

export const getEnvHintTitlePrefix = () => {
  if (envClient.VITE_ENV_EMOJI) return `${envClient.VITE_ENV_EMOJI} `;
  if (envClient.VITE_ENV_NAME) return `[${envClient.VITE_ENV_NAME}] `;
  return '';
};

/**
 * Environment marker for non-production builds: a thin line in the
 * environment colour plus a small label docked to it. It is only 20px tall
 * and sits above the app headers, so it does not cover the page content.
 */
export const EnvHint = () => {
  if (!envClient.VITE_ENV_NAME) {
    return null;
  }

  const color = envClient.VITE_ENV_COLOR;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[9999] flex flex-col items-center">
      <div className="h-0.5 w-full" style={{ background: color }} />
      <div
        className="flex items-center gap-1.5 rounded-b-md border border-t-0 bg-neutral-900/90 px-2 py-0.5 text-neutral-100 shadow-sm backdrop-blur-sm"
        style={{ borderColor: color }}
      >
        <span
          aria-hidden
          className="size-1.5 shrink-0 rounded-full"
          style={{ background: color }}
        />
        <span className="text-[0.625rem] leading-4 font-semibold tracking-[0.08em] uppercase">
          {envClient.VITE_ENV_NAME}
        </span>
      </div>
    </div>
  );
};
