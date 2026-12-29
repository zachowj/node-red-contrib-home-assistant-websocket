// @vitest-environment jsdom
import './HaHelpBar.js';

import { afterEach, describe, expect, it } from 'vitest';

const SITE =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/';
const DISCUSSIONS =
    'https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(markup: string) {
    document.body.innerHTML = markup;
    const el = document.querySelector('ha-ws-help-bar')!;
    await el.updateComplete;
    const links = () => [...el.shadowRoot!.querySelectorAll('a')];
    return { el, links };
}

describe('ha-ws-help-bar', () => {
    it('shows its strings and links to the node page', async () => {
        const { el, links } = await mount(
            '<ha-ws-help-bar page="api"></ha-ws-help-bar>',
        );

        const parts = [...el.shadowRoot!.querySelectorAll('span, a')];
        expect(parts.map((part) => part.textContent!.trim())).toEqual([
            'helpBar.lookingForHelp',
            'helpBar.documentation',
            '/',
            'helpBar.discussions',
            '/',
            'helpBar.discord',
        ]);
        expect(links().map((a) => [a.title, a.href])).toEqual([
            ['helpBar.documentation', `${SITE}node/api.html`],
            ['helpBar.discussions', DISCUSSIONS],
            ['Discord', 'https://discord.gg/QNdsZgNBnU'],
        ]);
    });

    it('links to the documentation home without a page', async () => {
        const { links } = await mount('<ha-ws-help-bar></ha-ws-help-bar>');
        expect(links()[0].href).toBe(SITE);
    });

    it('opens every link in a new tab that cannot reach the editor', async () => {
        const { links } = await mount(
            '<ha-ws-help-bar page="api"></ha-ws-help-bar>',
        );
        expect(links()).toHaveLength(3);
        for (const link of links()) {
            expect(link.target).toBe('_blank');
            expect(link.rel).toBe('noopener noreferrer');
        }
    });
});
