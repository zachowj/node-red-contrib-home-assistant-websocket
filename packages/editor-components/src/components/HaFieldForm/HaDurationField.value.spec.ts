// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { HaDurationField } from './HaDurationField.js';

beforeAll(async () => {
    installRedTranslate();
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    await import('./HaDurationField.js');
});
afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(value?: unknown) {
    const el = document.createElement(
        'ha-ws-duration-field',
    ) as HaDurationField;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    if (value !== undefined) el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const input = () =>
        el.shadowRoot!.querySelector<HTMLInputElement>('input#control')!;
    const unit = () =>
        el.shadowRoot!.querySelector('ha-ws-select') as
            (HTMLElement & { value: string; disabled: boolean }) | null;
    return { el, events, input, unit };
}

describe('ha-ws-duration-field value contract', () => {
    it('emits nothing for a value that is set, whatever its shape', async () => {
        for (const value of [
            {},
            { minutes: 90 },
            { hours: 1, minutes: 5, seconds: 30 },
            'not a duration',
        ]) {
            const { events } = await mount(value);
            expect(events).toEqual([]);
            document.body.innerHTML = '';
        }
    });

    it('reads one unit as an amount and its unit', async () => {
        const { input, unit } = await mount({ minutes: 90 });
        expect(input().value).toBe('90');
        expect(unit()!.value).toBe('minutes');
    });

    it('keeps several units, showing them as the placeholder', async () => {
        const { el, events, input, unit } = await mount({
            hours: 1,
            minutes: 5,
        });
        expect(input().value).toBe('');
        expect(input().placeholder).toBe('1h 5m');
        expect(unit()!.disabled).toBe(true);
        expect(el.value).toEqual({ hours: 1, minutes: 5 });
        expect(events).toEqual([]);
    });

    it('drops a picked unit when a value is set from outside', async () => {
        const { el, unit } = await mount();
        unit()!.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'hours' },
                bubbles: true,
                composed: true,
            }),
        );
        await el.updateComplete;
        expect(unit()!.value).toBe('hours');
        // a value with no unit of its own starts over on the default
        el.value = {};
        await el.updateComplete;
        expect(unit()!.value).toBe('seconds');
        el.value = { minutes: 5 };
        await el.updateComplete;
        expect(unit()!.value).toBe('minutes');
    });

    it('emits one unit when the user types an amount', async () => {
        const { el, events, input } = await mount({ minutes: 5 });
        input().value = '7';
        input().dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(events).toEqual([{ minutes: 7 }]);
    });
});
