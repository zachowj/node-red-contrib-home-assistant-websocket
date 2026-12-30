import vitest from '@vitest/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import { importX } from 'eslint-plugin-import-x';
import prettier from 'eslint-plugin-prettier/recommended';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import neostandard, { plugins } from 'neostandard';
import tseslint from 'typescript-eslint';

import { hardcodedText } from './scripts/hardcoded-text/eslint.mjs';

// Server files are transpiled one by one and the migrations package is never
// published, so only src/helpers/migrate.ts, which is bundled, may load it
// (agents/adr/0004)
const migrationsPackageMessage =
    'Take runtime values of the migrations package from src/helpers/migrate, or use `import type`.';

// jQuery belongs in src/editor/node-red/ (agents/adr/0008)
const jqueryMessage =
    'Use the DOM, a lib component or a function of src/editor/node-red/ instead of jQuery.';

const jqueryGlobals = ['$', 'jQuery'].map((name) => ({
    name,
    message: jqueryMessage,
}));
const jqueryPath = { name: 'jquery', message: jqueryMessage };
// The types: JQuery, JQuery.TriggeredEvent, typeof jQuery...
const jquerySyntax = {
    selector:
        ':matches(TSTypeReference, TSQualifiedName, TSTypeQuery, TSInterfaceHeritage) > Identifier[name=/^(jquery|\\$$)/i]',
    message: jqueryMessage,
};

// A node editor only wires (agents/adr/0010)
const thinEditorMessage =
    'A node editor only wires (agents/adr/0010): use editor.html, a lib component, editorRules.ts or a shared helper of src/editor/.';
const domMembers =
    '/^(addEventListener|querySelector(All)?|classList|style|innerHTML|textContent|append|prepend|createEditor)$/';
const viewProperties = '/^(renderItem|hidden|disabled|dataset)$/';
const thinEditorSyntax = [
    `MemberExpression[property.name=${domMembers}]`,
    `MemberExpression[computed=true][property.value=${domMembers}]`,
    `ObjectPattern > Property[key.name=${domMembers}]`,
    `AssignmentExpression > MemberExpression.left[property.name=${viewProperties}]`,
    // element.dataset.name = value
    'AssignmentExpression > MemberExpression.left > MemberExpression.object[property.name="dataset"]',
].map((selector) => ({ selector, message: thinEditorMessage }));

export default defineConfig([
    globalIgnores([
        '**/.*',
        '**/.*/**',
        '**/*.{cjs,mjs}',
        '**/coverage/',
        '**/dist/',
        '**/test-results/',
        '**/storybook-static/',
    ]),
    // Prettier handles formatting, so neostandard's style rules stay off.
    neostandard({ ts: true, noStyle: true, noJsx: true }),
    tseslint.configs.recommended,
    vitest.configs.recommended,
    prettier,
    {
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        plugins: {
            '@stylistic': plugins['@stylistic'],
            'import-x': importX,
            'simple-import-sort': simpleImportSort,
        },
        rules: {
            // Carried over from the standard config, which neostandard replaces.
            '@stylistic/lines-between-class-members': [
                'error',
                'always',
                { exceptAfterSingleLine: true },
            ],
            '@stylistic/spaced-comment': [
                'error',
                'always',
                {
                    line: { markers: ['*package', '!', '/', ',', '='] },
                    block: {
                        balanced: true,
                        markers: [
                            '*package',
                            '!',
                            ',',
                            ':',
                            '::',
                            'flow-include',
                        ],
                        exceptions: ['*'],
                    },
                },
            ],
            'dot-notation': ['error', { allowKeywords: true }],
            'import-x/export': 'error',
            'import-x/first': 'error',
            'import-x/no-absolute-path': [
                'error',
                { esmodule: true, commonjs: true, amd: false },
            ],
            'import-x/no-duplicates': 'error',
            'import-x/no-named-default': 'error',
            'import-x/no-webpack-loader-syntax': 'error',
            'n/no-deprecated-api': 'error',
            '@typescript-eslint/no-unused-expressions': [
                'error',
                {
                    allowShortCircuit: false,
                    allowTaggedTemplates: false,
                    allowTernary: false,
                },
            ],

            'simple-import-sort/imports': 'error',
            'simple-import-sort/exports': 'error',
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unused-vars': [
                'error',
                { caughtErrors: 'none' },
            ],
            '@typescript-eslint/ban-ts-comment': [
                'error',
                { 'ts-ignore': 'allow-with-description' },
            ],
            'no-prototype-builtins': 'off',
        },
    },
    {
        files: ['src/**/*.{js,ts}'],
        ignores: [
            'src/helpers/migrate.ts',
            // Editor code, which esbuild bundles
            'src/editor.ts',
            'src/editor/**',
            'src/nodes/**/editor/**',
            'src/nodes/**/editor*.*',
        ],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '(^@ha-websocket/|/packages/)migrations($|/)',
                            allowTypeImports: true,
                            message: migrationsPackageMessage,
                        },
                    ],
                },
            ],
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        ':matches(ImportExpression > Literal.source, CallExpression[callee.name="require"] > Literal)[value=/migrations($|\\u002F(src|nodes))/][value=/^@ha-websocket|packages/]',
                    message: migrationsPackageMessage,
                },
            ],
        },
    },
    {
        files: [
            'src/editor.ts',
            'src/editor/**/*.ts',
            'src/nodes/**/editor*.ts',
            'src/nodes/**/editor/**/*.ts',
        ],
        ignores: ['src/editor/node-red/**'],
        rules: {
            'no-restricted-globals': [
                'error',
                { globals: jqueryGlobals, checkGlobalObject: true },
            ],
            '@typescript-eslint/no-restricted-imports': [
                'error',
                { paths: [jqueryPath] },
            ],
            'no-restricted-syntax': ['error', jquerySyntax],
        },
    },
    // Node editors, not the shared code of src/editor/. Each rule replaces the
    // one above, so it repeats the jQuery entries
    {
        files: ['src/nodes/*/editor*.ts', 'src/nodes/*/editor/**/*.ts'],
        // no eslint-disable
        linterOptions: { noInlineConfig: true },
        rules: {
            'no-restricted-globals': [
                'error',
                {
                    globals: [
                        ...jqueryGlobals,
                        ...['document', 'window', 'addEventListener'].map(
                            (name) => ({ name, message: thinEditorMessage }),
                        ),
                    ],
                    checkGlobalObject: true,
                },
            ],
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    paths: [jqueryPath],
                    patterns: [
                        {
                            regex: '^(lit|lit-html|lit-element|@lit)($|/)|^@ha-websocket/editor-components/template$',
                            message: thinEditorMessage,
                        },
                        {
                            regex: '(^|/)editor/element$',
                            importNames: ['show'],
                            message: thinEditorMessage,
                        },
                        {
                            regex: '(^|/)node-red/fields$',
                            importNames: ['showRowsWhen', 'onFieldChange'],
                            message: thinEditorMessage,
                        },
                    ],
                },
            ],
            'no-restricted-syntax': [
                'error',
                jquerySyntax,
                ...thinEditorSyntax,
            ],
        },
    },
    {
        files: ['test/**/*.ts'],
        ignores: ['test/helpers/fakeWebsocket.ts'],
        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        'CallExpression[callee.name="mock"] > TSTypeParameterInstantiation > TSTypeReference[typeName.name="WebsocketAPI"]',
                    message:
                        'Use fakeWebsocket() from test/helpers/fakeWebsocket, which sets the values a mock leaves unusable.',
                },
            ],
        },
    },
    // Editor text comes from the locale files. The package has its own block,
    // and test/unit/hardcoded-text/ checks the node HTML
    hardcodedText(),
    {
        files: ['**/*.js'],
        rules: {
            '@typescript-eslint/no-require-imports': 'off',
        },
    },
]);
