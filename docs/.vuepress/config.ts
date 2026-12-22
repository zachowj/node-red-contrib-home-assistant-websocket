import { viteBundler } from '@vuepress/bundler-vite';
import { googleAnalyticsPlugin } from '@vuepress/plugin-google-analytics';
import { registerComponentsPlugin } from '@vuepress/plugin-register-components';
import { searchPlugin } from '@vuepress/plugin-search';
import { defaultTheme } from '@vuepress/theme-default';
import { defineUserConfig } from 'vuepress';
import { getDirname, path } from 'vuepress/utils';
import { markdownIncludePlugin } from '@vuepress/plugin-markdown-include';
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
        logo: '/logo-256.png',
        siteTitle: 'HA Nodes',
        navbar: [
            { text: 'Getting Started', link: '/guide/' },
            { text: 'Guides', link: '/guide/first-automation' },
            { text: 'Nodes', link: '/node/' },
            { text: 'Cookbook', link: '/cookbook/' },
            { text: 'Custom Integration', link: '/guide/custom_integration/' },
            { text: 'Scrubber', link: '/scrubber/' },
            {
                text: 'Help',
                items: [
                    { text: 'FAQ', link: '/FAQ.md' },
                    { text: 'Diagnostics', link: '/guide/diagnostics' },
                    { text: 'Issues', link: '/guide/issues' },
                    {
                        text: 'Breaking Changes',
                        link: '/guide/breaking-changes',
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
                    { text: 'Contributing', link: '/guide/development' },
                ],
            },
        ],
        sidebar: {
            '/cookbook/': [
                { text: 'Cookbook', link: '/cookbook/' },
                ...cookbookGroups,
            ],
            '/guide/': [
                ...sidebar(
                    guideGroups.filter((g) => g.text !== 'Contributing'),
                ),
                {
                    text: 'Custom Integration',
                    items: sidebarLinks([
                        '/guide/custom_integration/',
                        '/guide/custom_integration/entities',
                        '/guide/custom_integration/exposed-nodes',
                        '/guide/custom_integration/troubleshooting',
                    ]),
                },
                ...sidebar(
                    guideGroups.filter((g) => g.text === 'Contributing'),
                ),
            ],
            '/node/': [
                { text: 'All Nodes', link: '/node/' },
                ...sidebar(nodeGroups),
            ],
        },
    }),
});
