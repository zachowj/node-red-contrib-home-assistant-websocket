// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import copyText from '../../utils/clipboard.js';
import type { HaWebhookId } from './HaWebhookId.js';

vi.mock('../../utils/clipboard.js', () => ({ default: vi.fn() }));

beforeAll(async () => {
    await import('./HaWebhookId.js');
});

afterEach(() => {
    document.body.innerHTML = '';
    vi.mocked(copyText).mockReset();
});

async function mount(value: string) {
    const el = document.createElement('ha-ws-webhook-id') as HaWebhookId;
    const events: string[] = [];
    for (const type of ['value-changed', 'change']) {
        el.addEventListener(type, () => events.push(type));
    }
    const notified: unknown[] = [];
    el.addEventListener('ha-ws-notify', (e) => notified.push(e.detail));
    el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const find = <T extends HTMLElement>(selector: string) =>
        el.shadowRoot!.querySelector<T>(selector)!;
    return {
        el,
        events,
        notified,
        input: find<HTMLInputElement>('input'),
        copy: find<HTMLButtonElement>('#copyId'),
        refresh: find<HTMLButtonElement>('#refresh'),
    };
}

describe('ha-ws-webhook-id', () => {
    it('shows the id it is given, and fires nothing', async () => {
        const { el, input, events } = await mount('abc');

        jQuery(el).val('def');
        await el.updateComplete;

        expect(input.value).toBe('def');
        expect(events).toEqual([]);
    });

    it('gives a typed id', async () => {
        const { el, input, events } = await mount('abc');

        input.value = 'mine';
        input.dispatchEvent(new Event('input'));

        expect(jQuery(el).val()).toBe('mine');
        expect(events).toEqual(['value-changed']);
    });

    it('makes a new id on refresh', async () => {
        const { el, input, refresh, events } = await mount('abc');

        refresh.click();
        await el.updateComplete;

        expect(el.value).toMatch(/^[A-Za-z0-9]{32}$/);
        expect(input.value).toBe(el.value);
        expect(events).toEqual(['value-changed', 'change']);
    });

    for (const [copied, type, message] of [
        [true, 'success', 'webhookId.copied'],
        [false, 'error', 'webhookId.copyFailed'],
    ] as const) {
        it(`copies the webhook's URL and reports ${type}`, async () => {
            vi.mocked(copyText).mockResolvedValue(copied);
            const { el, copy, notified, events } = await mount('abc');

            copy.click();

            await vi.waitFor(() =>
                expect(notified).toEqual([{ type, message }]),
            );
            expect(copyText).toHaveBeenCalledExactlyOnceWith(
                'https://<ip>:<port>/api/webhook/abc',
            );
            expect(el.value).toBe('abc');
            expect(events).toEqual([]);
        });
    }

    it('names its buttons', async () => {
        const { copy, refresh } = await mount('abc');

        expect([copy, refresh].map((b) => [b.type, b.title])).toEqual([
            ['button', 'webhookId.copy'],
            ['button', 'webhookId.regenerate'],
        ]);
        expect(copy.getAttribute('aria-label')).toBe(copy.title);
        expect(refresh.getAttribute('aria-label')).toBe(refresh.title);
    });
});
