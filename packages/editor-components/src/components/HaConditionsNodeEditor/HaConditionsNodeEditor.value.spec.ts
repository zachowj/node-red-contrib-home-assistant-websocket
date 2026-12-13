// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { HaConditionsNodeEditor } from './HaConditionsNodeEditor.js';

beforeAll(async () => {
    installRedTranslate();
    // jsdom has none, and the listboxes watch their own size
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    await import('./HaConditionsNodeEditor.js');
});

async function mount() {
    const el = document.createElement(
        'ha-ws-conditions-node-editor',
    ) as HaConditionsNodeEditor;
    const events: Event[] = [];
    el.addEventListener('outputs-changed', (e) => events.push(e));
    document.body.append(el);
    await el.updateComplete;
    return { el, events };
}

const output = {
    title: 'Output 1',
    outputMode: 'default' as const,
    conditions: { condition: 'or' as const, conditions: [] },
};

describe('ha-ws-conditions-node-editor value contract', () => {
    it('emits nothing when the node editor sets it', async () => {
        const { el, events } = await mount();

        el.setValues([output]);
        el.value = [output];
        el.outputs = [{ ...output, id: 'a' }];
        await el.updateComplete;

        expect(events).toEqual([]);
    });
});
