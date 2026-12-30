// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { HaRegistrySelector } from './HaRegistrySelector.js';

async function mount(tag: string, props: Partial<HaRegistrySelector> = {}) {
    document.body.innerHTML = `<${tag}></${tag}>`;
    const el = document.body.firstElementChild as HaRegistrySelector;
    const changes: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        changes.push((e as CustomEvent<{ value: unknown }>).detail.value),
    );
    Object.assign(el, { serverId: 'one' }, props);
    await el.updateComplete;
    return { el, changes };
}

const shown = (el: HaRegistrySelector, selector: string) =>
    el.shadowRoot!.querySelector(selector)?.textContent?.trim();

/** The rows of the open picker, as the user reads them. */
async function offered(el: HaRegistrySelector) {
    el.shadowRoot!.querySelector<HTMLElement>('#control')!.click();
    await el.updateComplete;
    const list = el.shadowRoot!.querySelector('ha-ws-listbox')!;
    return list.items.map(({ value, label, description }) => [
        value,
        label,
        description,
    ]);
}

let fake: ReturnType<typeof installFakeHaDataSource>;

// jsdom lacks what an open picker needs
beforeAll(() => {
    vi.stubGlobal('CSS', { supports: () => false });
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    HTMLElement.prototype.showPopover = () => {};
    HTMLElement.prototype.hidePopover = () => {};
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
});

beforeEach(() => {
    fake = installFakeHaDataSource();
});

describe('ha-ws-device-selector', () => {
    const TAG = 'ha-ws-device-selector';

    beforeEach(async () => {
        await import('./HaDeviceSelector.js');
        fake.set('one', 'devices', [
            { id: 'd1', name: 'Hue bulb', area_id: 'kitchen' },
            { id: 'd2', name: 'Plug', name_by_user: 'Kettle plug' },
        ]);
        fake.set('one', 'areas', [{ area_id: 'kitchen', name: 'Kitchen' }]);
    });

    it('names devices and describes them by their area', async () => {
        const { el, changes } = await mount(TAG, { value: 'd1' });
        expect(shown(el, '#control .name')).toBe('Hue bulb');
        expect(shown(el, '#control .detail')).toBe('Kitchen');
        expect(await offered(el)).toEqual([
            ['d1', 'Hue bulb', 'Kitchen'],
            ['d2', 'Kettle plug', undefined],
        ]);
        expect(el.value).toBe('d1');
        expect(changes).toEqual([]);
    });

    it('shows ids when the server is set to show ids', async () => {
        fake.setDisplayMode('one', 'device', 'id');
        const { el } = await mount(TAG);
        expect(await offered(el)).toEqual([
            ['d1', 'd1', 'Kitchen'],
            ['d2', 'd2', undefined],
        ]);
    });

    it('describes no area the server does not have', async () => {
        fake.set('one', 'devices', [{ id: 'd1', area_id: 'gone' }]);
        const { el } = await mount(TAG);
        expect(await offered(el)).toEqual([['d1', 'd1', undefined]]);
    });

    it("gives a child device with no area its parent's area", async () => {
        fake.set('one', 'devices', [
            { id: 'strip', name: 'Strip', area_id: 'kitchen' },
            { id: 'out', name: 'Outlet', parent_device_id: 'strip' },
        ]);
        const { el } = await mount(TAG, { value: 'out' });
        expect(shown(el, '#control .detail')).toBe('Kitchen');
    });

    it("names the hub of a device with no area, after the hub's area", async () => {
        fake.set('one', 'devices', [
            { id: 'hub', name: 'Bridge', area_id: 'kitchen' },
            { id: 'shed', name: 'Stick' },
            { id: 'a', name: 'A', via_device_id: 'hub' },
            { id: 'b', name: 'B', via_device_id: 'shed' },
            { id: 'c', name: 'C', via_device_id: 'gone' },
        ]);
        const { el } = await mount(TAG, { value: 'a' });
        expect(shown(el, '#control .detail')).toBe('Kitchen › Bridge');
        expect(await offered(el)).toEqual([
            ['a', 'A', 'Kitchen › Bridge'],
            ['b', 'B', 'Stick'],
            ['hub', 'Bridge', 'Kitchen'],
            ['c', 'C', undefined],
            ['shed', 'Stick', undefined],
        ]);
    });

    it('names a hub without a name by its id', async () => {
        fake.set('one', 'devices', [
            { id: 'hub' },
            { id: 'a', name: 'A', via_device_id: 'hub' },
        ]);
        const { el } = await mount(TAG, { value: 'a' });
        expect(shown(el, '#control .detail')).toBe('hub');
    });

    it('fills in the area name when the areas arrive later', async () => {
        fake.set('late', 'devices', [{ id: 'd1', area_id: 'kitchen' }]);
        const { el } = await mount(TAG, { serverId: 'late' });
        expect(await offered(el)).toEqual([['d1', 'd1', undefined]]);
        fake.set('late', 'areas', [{ area_id: 'kitchen', name: 'Kitchen' }]);
        await el.updateComplete;
        expect(
            el.shadowRoot!.querySelector('ha-ws-listbox')!.items[0].description,
        ).toBe('Kitchen');
    });

    it('keeps an unknown id and marks it', async () => {
        const { el, changes } = await mount(TAG, { value: 'gone' });
        expect(el.value).toBe('gone');
        expect(shown(el, '#control .name')).toBe('gone');
        expect(shown(el, '.not-found')).toBe('picker.notFound');
        expect(changes).toEqual([]);
    });
});

describe('ha-ws-area-selector', () => {
    const TAG = 'ha-ws-area-selector';

    beforeEach(async () => {
        await import('./HaAreaSelector.js');
        fake.set('one', 'areas', [
            { area_id: 'kitchen', name: 'Kitchen' },
            { area_id: 'attic', name: 'Loft', floor_id: 'up' },
        ]);
        fake.set('one', 'floors', [{ floor_id: 'up', name: 'Upstairs' }]);
    });

    it('names areas and describes them by their floor', async () => {
        const { el, changes } = await mount(TAG, { value: 'attic' });
        expect(shown(el, '#control .name')).toBe('Loft');
        expect(shown(el, '#control .detail')).toBe('Upstairs');
        expect(await offered(el)).toEqual([
            ['kitchen', 'Kitchen', undefined],
            ['attic', 'Loft', 'Upstairs'],
        ]);
        expect(changes).toEqual([]);
    });

    it('shows ids when the server is set to show ids', async () => {
        fake.setDisplayMode('one', 'area', 'id');
        const { el } = await mount(TAG);
        expect(await offered(el)).toEqual([
            ['attic', 'attic', 'Loft'],
            ['kitchen', 'kitchen', 'Kitchen'],
        ]);
    });
});

describe.each([
    {
        tag: 'ha-ws-floor-selector',
        module: () => import('./HaFloorSelector.js'),
        kind: 'floors' as const,
        data: [
            { floor_id: 'up', name: 'Upstairs' },
            { floor_id: 'ground', name: 'Downstairs' },
        ],
        rows: [
            ['ground', 'Downstairs', undefined],
            ['up', 'Upstairs', undefined],
        ],
    },
    {
        tag: 'ha-ws-label-selector',
        module: () => import('./HaLabelSelector.js'),
        kind: 'labels' as const,
        data: [
            { label_id: 'night', name: 'Night' },
            { label_id: 'heat', name: 'Heating' },
        ],
        rows: [
            ['heat', 'Heating', undefined],
            ['night', 'Night', undefined],
        ],
    },
    {
        tag: 'ha-ws-action-selector',
        module: () => import('./HaActionSelector.js'),
        kind: 'services' as const,
        data: {
            light: {
                turn_on: { description: 'Turns a light on' },
                toggle: {},
            },
            cover: { open_cover: { description: 'Opens it' } },
        },
        rows: [
            ['cover.open_cover', 'cover.open_cover', 'Opens it'],
            ['light.toggle', 'light.toggle', undefined],
            ['light.turn_on', 'light.turn_on', 'Turns a light on'],
        ],
    },
])('$tag', ({ tag, module, kind, data, rows }) => {
    beforeEach(async () => {
        await module();
        fake.set('one', kind, data);
    });

    it('offers the server’s items by name', async () => {
        const { el, changes } = await mount(tag);
        expect(await offered(el)).toEqual(rows);
        expect(changes).toEqual([]);
    });

    it('keeps and names a stored value', async () => {
        const [value, label] = rows[1];
        const { el, changes } = await mount(tag, { value });
        expect(el.value).toBe(value);
        expect(shown(el, '#control .name')).toBe(label);
        expect(shown(el, '.not-found')).toBeUndefined();
        expect(changes).toEqual([]);
    });

    it('keeps unknown ids and marks them', async () => {
        const value = ['gone', rows[0][0]!];
        const { el, changes } = await mount(tag, { multiple: true, value });
        expect(el.value).toBe(value);
        expect(
            [
                ...el.shadowRoot!.querySelectorAll('.entry:has(.entry-remove)'),
            ].map((chip) => !!chip.querySelector('.not-found')),
        ).toEqual([true, false]);
        expect(changes).toEqual([]);
    });

    it('offers only the allowed ids, keeping a value outside them', async () => {
        const [value] = rows[0];
        const { el, changes } = await mount(tag, {
            value,
            allowedIds: [rows[1][0]!],
        });
        expect(await offered(el)).toEqual([rows[1]]);
        expect(el.value).toBe(value);
        expect(shown(el, '.not-found')).toBeUndefined();
        expect(changes).toEqual([]);
    });

    const clearButton = (el: HaRegistrySelector) =>
        el.shadowRoot!.querySelector<HTMLButtonElement>('button.clear');

    it('has a clear control only when asked for one', async () => {
        const [value] = rows[0];
        const { el } = await mount(tag, { value });
        expect(clearButton(el)).toBeNull();
    });

    it('clears a clearable value on the clear control', async () => {
        const [value] = rows[0];
        const { el, changes } = await mount(tag, { value, clearable: true });
        const bound: unknown[] = [];
        el.addEventListener('change', () => bound.push(el.value));
        clearButton(el)!.click();
        await el.updateComplete;
        expect(el.value).toBe('');
        expect(changes).toEqual(['']);
        expect(bound).toEqual(['']);
        expect(clearButton(el)!.disabled).toBe(true);
    });

    it('leaves missing data to the host to warn about', async () => {
        const { el } = await mount(tag, { serverId: 'new' });
        expect(shown(el, '.status')).toBeUndefined();
    });
});
