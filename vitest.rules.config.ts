import { defineConfig } from 'vitest/config'

// Só roda dentro de `firebase emulators:exec` (npm run test:rules).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.rules.test.ts'],
    testTimeout: 20000,
  },
})
