import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  /* config options here */
};

// withSentryConfig also uploads source maps to Sentry at build time, so
// stack traces in error reports show your actual readable TypeScript
// instead of minified production JS. Safe to keep even before a Sentry
// account exists - it just skips the upload step if SENTRY_AUTH_TOKEN
// isn't set (see the setup notes for that env var).
export default withSentryConfig(nextConfig, {
  silent: true,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
});
