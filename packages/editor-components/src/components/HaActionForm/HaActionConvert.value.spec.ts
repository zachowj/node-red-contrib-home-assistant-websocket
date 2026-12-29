// @vitest-environment jsdom
import './HaActionConvert.js';

import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => (document.body.innerHTML = ''));

async function mount() {
    const el = document.createElement('ha-ws-action-convert');
    document.body.append(el);
    await el.updateComplete;
    const pressed = vi.fn();
    el.addEventListener('action-convert', pressed);
    return {
        el,
        pressed,
        button: el.shadowRoot!.querySelector('button')!,
        reason: el.shadowRoot!.querySelector('span')!,
    };
}

// without RED, a key translates to itself
describe('ha-ws-action-convert', () => {
    it('fires action-convert when pressed', async () => {
        const { pressed, button } = await mount();
        button.click();
        expect(pressed).toHaveBeenCalledOnce();
    });

    it('says why it is disabled', async () => {
        const { el, pressed, button, reason } = await mount();
        expect(reason.textContent).toBe('');
        el.disabled = true;
        el.reason = 'parse';
        await el.updateComplete;
        expect(reason.textContent).toBe('actionConvert.parse');
        button.click();
        expect(pressed).not.toHaveBeenCalled();
    });
});
