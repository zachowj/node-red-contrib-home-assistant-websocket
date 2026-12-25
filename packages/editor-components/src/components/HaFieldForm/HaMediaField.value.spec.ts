// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { HaMediaField } from './HaMediaField.js';

beforeAll(async () => {
    installRedTranslate();
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    await import('./HaMediaField.js');
});
afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(value?: unknown) {
    const el = document.createElement('ha-ws-media-field') as HaMediaField;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    if (value !== undefined) el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const box = (id: string) =>
        el.shadowRoot!.querySelector<HTMLInputElement>(`input#${id}`)!;
    const type = (id: string, text: string) => {
        const input = box(id);
        input.value = text;
        input.dispatchEvent(new Event('input'));
    };
    return { el, events, box, type };
}

describe('ha-ws-media-field', () => {
    it('shows the stored ID and type and emits nothing on load', async () => {
        const { events, box } = await mount({
            media_content_id: 'a',
            media_content_type: 'music',
        });
        expect(box('control').value).toBe('a');
        expect(box('media_content_type').value).toBe('music');
        expect(events).toEqual([]);
    });

    it('starts a new object when the value is null', async () => {
        const { events, box, type } = await mount(null);
        expect(box('control').value).toBe('');
        type('control', 'a');
        expect(events).toEqual([{ media_content_id: 'a' }]);
    });

    it('emits the media object and keeps the other keys', async () => {
        const { events, type } = await mount({
            media_content_type: 'music',
            metadata: { browse_entity_id: 'media_player.x' },
        });
        type('control', 'media-source://x.mp3');
        expect(events).toEqual([
            {
                media_content_id: 'media-source://x.mp3',
                media_content_type: 'music',
                metadata: { browse_entity_id: 'media_player.x' },
            },
        ]);
    });

    it('drops the key of an emptied box', async () => {
        const { events, type } = await mount({
            media_content_id: 'a',
            media_content_type: 'music',
        });
        type('media_content_type', '');
        expect(events).toEqual([{ media_content_id: 'a' }]);
    });

    it.each([
        ['a list', [{ media_content_id: 'a' }, { media_content_id: 'b' }]],
        ['a string', 'media-source://x.mp3'],
    ])('shows %s read-only and keeps it', async (_, value) => {
        const { el, events } = await mount(value);
        expect(el.shadowRoot!.querySelector('input')).toBeNull();
        const shown = el.shadowRoot!.querySelector('textarea')!;
        expect(shown.readOnly).toBe(true);
        expect(JSON.parse(shown.value)).toEqual(value);
        expect(el.value).toEqual(value);
        expect(events).toEqual([]);
    });
});
