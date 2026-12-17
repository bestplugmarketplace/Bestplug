import { after } from 'next/server';

/**
 * Run non-critical work (push notifications, emails, outgoing webhooks) after
 * the response has been sent, so it never delays the customer's order, and on
 * Vercel it is kept alive until it finishes instead of being cut off when the
 * response returns. Errors are logged and never affect the request.
 *
 * Falls back to plain fire-and-forget if called outside a request scope.
 */
export function runAfterResponse(...tasks: Array<() => Promise<unknown> | unknown>) {
  const run = async () => {
    await Promise.allSettled(
      tasks.map(async (t) => {
        try {
          await t();
        } catch (e) {
          console.error('[background task failed]', (e as any)?.message || e);
        }
      })
    );
  };
  try {
    after(run);
  } catch {
    void run();
  }
}
