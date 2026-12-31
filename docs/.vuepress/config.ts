import { viteBundler } from '@vuepress/bundler-vite';
import { googleAnalyticsPlugin } from '@vuepress/plugin-google-analytics';
import { registerComponentsPlugin } from '@vuepress/plugin-register-components';
import { redirectPlugin } from '@vuepress/plugin-redirect';
import { searchPlugin } from '@vuepress/plugin-search';
import { defaultTheme } from '@vuepress/theme-default';
import { defineUserConfig } from 'vuepress';
import { getDirname, path } from 'vuepress/utils';
import { markdownIncludePlugin } from '@vuepress/plugin-markdown-include';
import { redirects } from './redirects';
import {
    checkNavigation,
    cookbookGroups,
    guideGroups,
    nodeGroups,
} from './navigation';

const __dirname = getDirname(import.meta.url);

const sidebarLinks = (links: string[]) => links.map((link) => ({ link }));

// Sidebar entries take only link and optional label; index-page fields stay out.
const sidebar = (groups: NavGroup[]) =>
    groups.map(({ text, items }) => ({
        text,
        items: items.map(({ link, text }) => ({ link, text })),
    }));

checkNavigation(__dirname + '/..');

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
        registerComponentsPlugin({
            componentsDir: path.resolve(__dirname, './components'),
        }),
        redirectPlugin({ config: redirects }),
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
        // JSONata has no Shiki grammar; JavaScript is the closest highlighting.
        markdownPlugins: { shiki: { langAlias: { jsonata: 'javascript' } } },
        // AI co-authors come from commit trailers; keep them off the pages.
        themePlugins: {
            git: {
                contributors: {
                    transform: (contributors) =>
                        contributors.filter(
                            ({ name, email }) =>
                                email !== 'noreply@anthropic.com' &&
                                email !== 'cursoragent@cursor.com' &&
                                name !== 'Copilot',
                        ),
                },
            },
        },
        logo: '/logo-256.png',
        siteTitle: 'HA Nodes',
        navbar: [
            { text: 'Getting Started', link: '/getting-started' },
            { text: 'Guides', link: '/guides/action' },
            { text: 'Nodes', link: '/node/' },
            { text: 'Cookbook', link: '/cookbook/' },
            { text: 'Integration', link: '/custom-integration/' },
            { text: 'Scrubber', link: '/scrubber/' },
            {
                text: 'Help',
                items: [
                    { text: 'FAQ', link: '/faq' },
                    { text: 'Diagnostics', link: '/help/diagnostics' },
                    { text: 'Issues', link: '/help/issues' },
                    {
                        text: 'Breaking Changes',
                        link: '/help/breaking-changes',
                    },
                ],
            },
            {
                text: 'Community',
                items: [
                    {
                        text: 'Discussions',
                        link: 'https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions',
                    },
                    {
                        text: 'Discord',
                        link: 'https://discord.gg/QNdsZgNBnU',
                    },
                    {
                        text: 'GitHub',
                        link: 'https://github.com/zachowj/node-red-contrib-home-assistant-websocket',
                    },
                    { text: 'Contributing', link: '/contributing/development' },
                ],
            },
        ],
        sidebar: {
            '/cookbook/': [
                { text: 'Cookbook', link: '/cookbook/' },
                ...sidebar(cookbookGroups),
            ],
            ...Object.fromEntries(
                [
                    '/getting-started',
                    '/first-automation',
                    '/guides/',
                    '/help/',
                    '/contributing/',
                ].map((prefix) => [prefix, sidebar(guideGroups)]),
            ),
            '/custom-integration/': [
                {
                    text: 'Integration',
                    items: sidebarLinks([
                        '/custom-integration/',
                        '/custom-integration/entities',
                        '/custom-integration/exposed-nodes',
                        '/custom-integration/troubleshooting',
                    ]),
                },
            ],
            '/node/': [
                { text: 'All Nodes', link: '/node/' },
                ...sidebar(nodeGroups),
            ],
        },
    }),
});
