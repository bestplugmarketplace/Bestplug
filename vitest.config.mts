import { defineConfig } from 'vitest/config';
import path from 'path';

// Scoped deliberately to pure, dependency-free functions only (pricing
// math, the dispute-chat content filter, loyalty tiers) - these are
// exactly the places a small typo has real financial or safety
// consequences, and they don't need a database or a running server to
// test, unlike API routes. Testing the routes themselves would need a
// much heavier setup (a real or mocked MongoDB, auth tokens, etc.) -
// worth doing later if this proves useful, not the starting scope.
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['lib/**/*.test.ts'],
    // pricing.ts and panelPricing.ts each transitively import
    // lib/mongodb.ts (for their OTHER exports, like getMarkups() -
    // dbConnect itself is never actually called by any of these tests)
    // - and mongodb.ts throws immediately at import time if
    // MONGODB_URI is unset. This dummy value only satisfies that
    // guard so the import succeeds; no test here ever opens a real
    // connection with it.
    env: {
      MONGODB_URI: 'mongodb://localhost:27017/test',
    },
  },
});
