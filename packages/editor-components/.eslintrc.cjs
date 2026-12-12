// Package-scoped rules on top of the repo root .eslintrc.js (Lit and Storybook).
module.exports = {
    extends: ['plugin:lit/recommended', 'plugin:storybook/recommended'],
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
    overrides: [
        {
            files: ['**/*.spec.ts', '**/*.stories.ts', 'src/test-helpers/**'],
            rules: { 'no-console': 'off' },
        },
        {
            files: ['**/*.e2e.spec.ts'],
            rules: {
                '@vitest/expect-expect': [
                    'error',
                    { assertFunctionNames: ['expect', 'expectJustBelow'] },
                ],
            },
        },
    ],
};
