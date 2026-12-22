import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        // Browser (Playwright) specs run elsewhere: `test/e2e/` under
        // `pnpm test:e2e`, and packages/ through that package's own vitest
        // config (`pnpm --filter @ha-websocket/editor-components test:browser`).
        exclude: [
            ...configDefaults.exclude,
            'packages/**/*.e2e.spec.ts',
            'test/e2e/**',
        ],
        coverage: {
            provider: 'v8',
            reporter: ['html', 'lcov', 'text-summary'],
            include: ['src/**', 'packages/*/src/**'],
            // editor-components coverage comes from its own browser run
            exclude: ['packages/editor-components/**'],
        },
    },
});
