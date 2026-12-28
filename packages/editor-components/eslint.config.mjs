// Package-scoped rules on top of the repo root config (Lit and Storybook).
import { defineConfig } from 'eslint/config';
import lit from 'eslint-plugin-lit';
import storybook from 'eslint-plugin-storybook';

import root from '../../eslint.config.mjs';
import { hardcodedText } from '../../scripts/hardcoded-text/eslint.mjs';

export default defineConfig([
    root,
    lit.configs['flat/recommended'],
    storybook.configs['flat/recommended'],
    {
        rules: {
            'no-console': ['warn', { allow: ['warn', 'error'] }],
            // Types and decorated classes are declared after use in this package.
            'no-use-before-define': 'off',
            '@typescript-eslint/no-unused-vars': [
                'error',
                {
                    caughtErrors: 'none',
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_',
                },
            ],
        },
    },
    hardcodedText({
        files: ['src/**/*.ts'],
        // no user sees these
        ignores: [
            '**/*.{spec,stories}.ts',
            '**/*.d.ts',
            'src/test-helpers/**',
            'src/utils/field-kind-samples.ts',
            'src/components/ConditionsEditorDemo/**',
        ],
    }),
    {
        files: ['**/*.spec.ts', '**/*.stories.ts', 'src/test-helpers/**'],
        rules: { 'no-console': 'off' },
    },
    {
        files: ['**/*.e2e.spec.ts'],
        rules: {
            'vitest/expect-expect': [
                'error',
                { assertFunctionNames: ['expect', 'expectJustBelow'] },
            ],
        },
    },
]);
