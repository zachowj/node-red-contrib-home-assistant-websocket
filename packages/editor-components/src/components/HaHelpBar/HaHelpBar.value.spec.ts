// @vitest-environment jsdom
import './HaHelpBar.js';

import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { translationLink as translationLinkFor } from '../../utils/translation-link.js';

const SITE =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/';
const DISCUSSIONS =
    'https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions';

const WEBLATE =
    'https://hosted.weblate.org/projects/node-red-contrib-home-assistant-websocket/';

afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    vi.restoreAllMocks();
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

describe('ha-ws-help-bar translation link', () => {
    /** The link under the help links, in an editor that Node-RED shows in `language`. */
    async function translationLink(language: string) {
        vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
        const { el } = await mount('<ha-ws-help-bar></ha-ws-help-bar>');
        return el.shadowRoot!.querySelector<HTMLAnchorElement>('a.translate');
    }

    it('asks for help with a shipped translation on its Weblate page', async () => {
        const link = await translationLink('de-AT');
        expect(link!.textContent!.trim()).toBe('helpBar.improveTranslation');
        expect(link!.href).toBe(`${WEBLATE}editor/de/`);
        expect(link!.target).toBe('_blank');
        expect(link!.rel).toBe('noopener noreferrer');
    });

    it('asks for a new translation on the project page', async () => {
        // Portuguese ships for Brazil only, so Portugal's editor is in English
        const link = await translationLink('pt-PT');
        expect(link!.textContent!.trim()).toBe('helpBar.translateInto');
        expect(link!.href).toBe(WEBLATE);
    });

    it.each([
        ['it-IT', 'Italian'],
        ['pt-PT', 'European Portuguese'],
    ])('names the language of %s %s', (language, name) => {
        vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
        expect(translationLinkFor()?.unshippedName).toBe(name);
    });

    it('asks for nothing once a language is proofread', () => {
        vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-AT');
        expect(translationLinkFor(['de'])).toBeUndefined();
    });

    it.each(['en', 'en-US', 'en-GB'])('shows nothing in %s', async (lang) => {
        expect(await translationLink(lang)).toBeNull();
    });

    it("follows Node-RED's language setting over the browser's", async () => {
        localStorage.setItem('editor-language', 'zh-CN');
        const link = await translationLink('en-US');
        expect(link!.href).toBe(`${WEBLATE}editor/zh_Hans/`);
    });

    it('knows every language the package ships', async () => {
        const shipped = readdirSync(
            resolve(__dirname, '../../../../../locales'),
        ).filter((lang) => lang !== 'en-US');
        expect(shipped).not.toHaveLength(0);
        for (const lang of shipped) {
            const link = await translationLink(lang);
            expect(link!.href).toContain(`${WEBLATE}editor/`);
        }
    });
});
