const { defineConfig } = require('@playwright/test');

/* The phone is the primary interface for this store, so it is also the default
   test device. Start the static server first: `python3 -m http.server 4173`. */
module.exports = defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.js',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 375, height: 800 },
    reducedMotion: 'reduce',
  },
});
