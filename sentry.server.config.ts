// Runs on the server (API routes, server components) - catches errors
// that only ever show up as a stack trace in Vercel's logs today,
// scrollable and easy to miss versus an alert the moment something
// actually breaks.
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,
});
