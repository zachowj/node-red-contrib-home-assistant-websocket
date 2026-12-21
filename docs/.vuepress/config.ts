import { viteBundler } from '@vuepress/bundler-vite';
import { copyCodePlugin } from '@vuepress/plugin-copy-code';
import { googleAnalyticsPlugin } from '@vuepress/plugin-google-analytics';
import { registerComponentsPlugin } from '@vuepress/plugin-register-components';
import { searchPlugin } from '@vuepress/plugin-search';
import { defaultTheme } from '@vuepress/theme-default';
import { defineUserConfig } from 'vuepress';
import { getDirname, path } from 'vuepress/utils';
import { markdownIncludePlugin } from '@vuepress/plugin-markdown-include';

const __dirname = getDirname(import.meta.url);

const sidebarLinks = (links: string[]) => links.map((link) => ({ link }));

export default defineUserConfig({
    bundler: viteBundler(),
    base: '/node-red-contrib-home-assistant-websocket/',
    title: 'node-red-contrib-home-assistant-websocket',
    description:
        'A suite of nodes that seamlessly integrates Home Assistant with Node-RED',
    // VuePress defaults plus agent-skill config and ADRs, which are not user documentation.
    pagePatterns: ['**/*.md', '!.vuepress', '!node_modules'],
    head: [
        [
            'link',
            {
                rel: 'icon',
                href: '/node-red-contrib-home-assistant-websocket/favicon.ico',
                size: '32x32',
            },
        ],
        [
            'link',
            {
                rel: 'icon',
                href: '/node-red-contrib-home-assistant-websocket/icon.svg',
                type: 'image/svg+xml',
            },
        ],
    ],
    plugins: [
        googleAnalyticsPlugin({ id: 'G-T0F3RKFVF3' }),
        copyCodePlugin(),
        registerComponentsPlugin({
            componentsDir: path.resolve(__dirname, './components'),
        }),
        searchPlugin(),
        markdownIncludePlugin({
            resolvePath: (str: string) =>
                str.replace(
                    /^@snippets/,
                    path.resolve(__dirname, './snippets'),
                ),
        }),
    ],
    markdown: {
        importCode: {
            handleImportPath: (str) =>
                str.replace(
                    /^@examples/,
                    path.resolve(__dirname, '../../examples'),
                ),
        },
    },
    theme: defaultTheme({
        logo: '/logo-256.png',
        siteTitle: 'HA Nodes',
        navbar: [
            { text: 'Guides', link: '/guide/' },
            { text: 'Nodes', link: '/node/' },
            { text: 'FAQ', link: '/FAQ.md' },
            { text: 'Cookbook', link: '/cookbook/' },
            { text: 'Scrubber', link: '/scrubber/' },
            {
                text: 'Discussions',
                link: 'https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions',
            },
            {
                text: 'Discord',
                link: 'https://discord.gg/QNdsZgNBnU',
            },
            {
                text: 'Github',
                link: 'https://github.com/zachowj/node-red-contrib-home-assistant-websocket',
            },
        ],
        sidebar: {
            '/cookbook/': [
                {
                    text: 'Cookbook',
                    items: [
                        {
                            text: 'JSONata',
                            items: sidebarLinks([
                                '/cookbook/jsonata/action',
                                '/cookbook/jsonata/change-node',
                                '/cookbook/jsonata/current-state',
                                '/cookbook/jsonata/events-state',
                                '/cookbook/jsonata/functions',
                                '/cookbook/jsonata/sensor',
                                '/cookbook/jsonata/switch-node',
                                '/cookbook/jsonata/trigger-state',
                            ]),
                        },
                        ...sidebarLinks([
                            '/cookbook/motion-triggered-light',
                            '/cookbook/saving-and-restoring-states',
                            '/cookbook/get-state_changed-events-based-on-area',
                            '/cookbook/sun-events',
                            '/cookbook/vacation-mode',
                            '/cookbook/expiration-date-monitor',
                            '/cookbook/using-date-and-time-entities-to-trigger-flows',
                            '/cookbook/check-if-an-entity-was-turned-on-in-the-last-24-hours',
                            '/cookbook/starting-flow-after-home-assistant-restart',
                            '/cookbook/holiday-lights-scheduler-and-demo-mode-for-wled',
                            '/cookbook/actionable-notifications-subflow-for-android',
                        ]),
                    ],
                },
            ],
            '/guide/': [
                {
                    text: 'Guides',
                    items: [
                        ...sidebarLinks([
                            '/guide/',
                            '/guide/first-automation',
                            '/guide/action',
                            '/guide/conditionals',
                            '/guide/trigger-state-to-events-state',
                            '/guide/mustache-templates',
                        ]),
                        {
                            text: 'JSONata',
                            items: sidebarLinks([
                                '/guide/jsonata/',
                                '/guide/jsonata/jsonata-primer',
                            ]),
                        },
                        ...sidebarLinks([
                            '/guide/output-properties',
                            '/guide/diagnostics',
                            '/guide/issues',
                            '/guide/breaking-changes',
                        ]),
                    ],
                },
                {
                    text: 'Custom Integration',
                    items: sidebarLinks([
                        '/guide/custom_integration/',
                        '/guide/custom_integration/entities',
                        '/guide/custom_integration/exposed-nodes',
                        '/guide/custom_integration/troubleshooting',
                    ]),
                },
                {
                    text: 'Contribute to',
                    items: sidebarLinks([
                        '/guide/development',
                        '/guide/documentation',
                        '/guide/editor-components',
                    ]),
                },
            ],
            '/node/': [
                {
                    text: 'Config Nodes',
                    items: sidebarLinks([
                        '/node/device-config',
                        '/node/entity-config',
                        '/node/config-server',
                    ]),
                },

                {
                    text: 'General Nodes',
                    items: sidebarLinks([
                        '/node/action',
                        '/node/API',
                        '/node/current-state',
                        '/node/device',
                        '/node/events-all',
                        '/node/events-calendar',
                        '/node/events-state',
                        '/node/fire-event',
                        '/node/get-entities',
                        '/node/get-history',
                        '/node/poll-state',
                        '/node/render-template',
                        '/node/sentence',
                        '/node/tag',
                        '/node/time',
                        '/node/trigger-state',
                        '/node/wait-until',
                        '/node/webhook',
                        '/node/zone',
                    ]),
                },
                {
                    text: 'Entity Nodes',
                    items: [
                        ...sidebarLinks([
                            '/node/binary-sensor',
                            '/node/button',
                            '/node/entity',
                            '/node/number',
                            '/node/select',
                            '/node/sensor',
                            '/node/switch',
                            '/node/text',
                        ]),
                        { text: 'Time', link: '/node/time-entity' },
                        ...sidebarLinks(['/node/update-config']),
                    ],
                },
            ],
        },
    }),
});
