import './HaHelpBar.js';

import { afterEach, describe, expect, it } from 'vitest';

const SITE =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(page?: string) {
    const el = document.createElement('ha-ws-help-bar');
    el.labels = {
        title: 'Need a hand?',
        documentation: 'Docs',
        discussions: 'Forum',
        discord: 'Chat',
    };
    if (page !== undefined) el.page = page;
    document.body.append(el);
    await el.updateComplete;
    const links = () => [...el.shadowRoot!.querySelectorAll('a')];
    return { el, links };
}

describe('ha-ws-help-bar', () => {
    it('shows the labels and links to the node page', async () => {
        const { el, links } = await mount('api');

        const parts = [...el.shadowRoot!.querySelectorAll('span, a')];
        expect(parts.map((part) => part.textContent!.trim())).toEqual([
            'Need a hand?',
            'Docs',
            '/',
            'Forum',
            '/',
            'Chat',
        ]);
        expect(links().map((a) => [a.textContent, a.title, a.href])).toEqual([
            ['Docs', 'Docs', `${SITE}node/api.html`],
            [
                'Forum',
                'Forum',
                'https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions',
            ],
            ['Chat', 'Discord', 'https://discord.gg/QNdsZgNBnU'],
        ]);
    });

    it('shows nothing without labels', async () => {
        const el = document.createElement('ha-ws-help-bar');
        document.body.append(el);
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector('a, span')).toBeNull();
    });

    it('links to the documentation home without a page', async () => {
        const { links } = await mount();
        expect(links()[0].href).toBe(SITE);
    });

    it('opens every link in a new tab that cannot reach the editor', async () => {
        const { links } = await mount('api');
        for (const link of links()) {
            expect(link.target).toBe('_blank');
            expect(link.rel).toBe('noopener noreferrer');
        }
    });
});
