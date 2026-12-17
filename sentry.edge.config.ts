// Runs in the Edge runtime - specifically covers middleware.ts (the
// custom-domain routing logic), which runs on every single page request
// site-wide and was deliberately built to never throw, but this is the
// safety net that would tell you immediately if it ever did anyway.
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,
});
