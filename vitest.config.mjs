import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // Browser (Playwright) specs in packages/ run through that package's own
        // vitest config (`pnpm --filter @ha-websocket/editor-components test:browser`).
        exclude: [...configDefaults.exclude, 'packages/**/*.e2e.spec.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['html'],
        },
    },
});
