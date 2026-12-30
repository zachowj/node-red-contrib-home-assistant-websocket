import './HaAlert.js';
import '../../styles/nrwc-variables.css';

import { afterEach, describe, expect, it } from 'vitest';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(html: string) {
    document.body.innerHTML = `<div style="width: 300px">${html}</div>`;
    const el = document.querySelector('ha-ws-alert')!;
    await el.updateComplete;
    return el;
}

const background = (el: Element) => getComputedStyle(el).backgroundColor;

describe('ha-ws-alert', () => {
    it('shows its message and links in the error look', async () => {
        const el = await mount(
            '<ha-ws-alert>Broken, see <a href="#help">help</a></ha-ws-alert>',
        );
        expect(el.innerText).toBe('Broken, see help');
        expect(background(el)).toBe('rgb(253, 223, 223)');
        expect(getComputedStyle(el).padding).toBe('10px');
        expect(el.querySelector('a')!.getClientRects()).toHaveLength(1);
    });

    it.each(['error', 'warning'])(
        'draws links in the colour of its %s text, not the page link colour',
        async (type) => {
            const page = document.createElement('style');
            page.textContent = '.page a { color: rgb(232, 74, 74); }';
            document.head.append(page);
            const el = await mount(
                `<ha-ws-alert type="${type}"><a href="#help">help</a></ha-ws-alert>`,
            );
            el.parentElement!.className = 'page';

            const link = getComputedStyle(el.querySelector('a')!);

            expect(link.color).toBe(getComputedStyle(el).color);
            expect(link.textDecorationLine).toBe('underline');
            page.remove();
        },
    );

    it('has a warning look', async () => {
        const el = await mount(
            '<ha-ws-alert type="warning">Warning</ha-ws-alert>',
        );
        expect(background(el)).toBe('rgb(119, 221, 119)');
    });

    it('wraps long text instead of widening what holds it', async () => {
        const el = await mount(
            `<ha-ws-alert>${'long'.repeat(100)}</ha-ws-alert>`,
        );
        const holder = el.parentElement!;
        expect(holder.scrollWidth).toBe(300);
        holder.style.width = 'min-content';
        expect(el.getBoundingClientRect().width).toBeLessThan(50);
    });

    it('is hidden by `hidden`', async () => {
        const el = await mount('<ha-ws-alert hidden>Gone</ha-ws-alert>');
        expect(el.getClientRects()).toHaveLength(0);
        el.hidden = false;
        expect(el.getClientRects()).toHaveLength(1);
    });
});
