// Runs in the visitor's browser: reports client-side crashes to Sentry.
//
// Sentry v10 on Next.js 16 loads THIS file (instrumentation-client.ts); the old
// sentry.client.config.ts is ignored by the default Turbopack build, which is
// why no browser errors were ever recorded.
//
// If NEXT_PUBLIC_SENTRY_DSN isn't set the SDK simply does nothing.
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  // A modest sample of normal page loads for performance data.
  tracesSampleRate: 0.1,
  // Only record a session replay when an error actually happens.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 1.0,
});

// The replay recorder is a sizeable chunk of JavaScript. Load it after the
// page is up (instead of bundling it into every page) so pages stay fast.
if (typeof window !== 'undefined') {
  const addReplay = () => {
    Sentry.lazyLoadIntegration('replayIntegration')
      .then((replay) => Sentry.addIntegration(replay()))
      .catch(() => {});
  };
  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(addReplay, { timeout: 5000 });
  } else {
    setTimeout(addReplay, 3000);
  }
}

// Lets Sentry trace client-side navigations in the App Router.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
