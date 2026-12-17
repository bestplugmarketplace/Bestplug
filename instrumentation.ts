// Next.js calls this automatically on startup - it's what actually loads
// the right Sentry config for whichever runtime the app is currently
// running in (this file itself runs in BOTH, so it can't import
// server-only or edge-only code directly - it has to branch first).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}
