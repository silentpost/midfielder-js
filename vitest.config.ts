import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    // Forms live on the customer's site, so every post in the tests is
    // cross-origin, like in real life.
    environmentOptions: { jsdom: { url: 'http://customer.test/contact' } },
    restoreMocks: true,
  },
});
