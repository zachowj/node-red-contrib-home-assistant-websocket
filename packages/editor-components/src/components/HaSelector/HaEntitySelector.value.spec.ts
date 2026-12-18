// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    entities,
    installFakeHaDataSource,
} from '../../test-helpers/fake-ha-data-source.js';
import type { HaEntitySelector } from './HaEntitySelector.js';

const TAG = 'ha-ws-entity-selector';
const items = [
    { value: 'light.kitchen', label: 'Kitchen Light' },
    { value: 'lock.front_door', label: 'Front Door' },
];

/** An element as the edit template leaves it: in the page, not yet defined. */
function insert(html = `<${TAG} id="node-input-entity"></${TAG}>`) {
    document.body.innerHTML = html;
    const el = document.body.firstElementChild as HaEntitySelector;
    const changes: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        changes.push((e as CustomEvent<{ value: unknown }>).detail.value),
    );
    return { el, changes };
}

async function mount(props: Partial<HaEntitySelector> = {}) {
    await import('./HaEntitySelector.js');
    const { el, changes } = insert();
    Object.assign(el, { items }, props);
    await el.updateComplete;
    return { el, changes };
}

const field = (el: HaEntitySelector) =>
    el.shadowRoot!.querySelector<HTMLElement>('#control')!;
const chips = (el: HaEntitySelector) =>
    [...el.shadowRoot!.querySelectorAll('.entry .name')].map(
        (chip) => chip.textContent,
    );

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-entity-selector hover text', () => {
    it('gives the name and id on the field', async () => {
        const { el } = await mount({ value: 'light.kitchen' });
        expect(field(el).title).toBe('Kitchen Light\nlight.kitchen');
    });

    it('gives the id once when there is no name', async () => {
        const { el } = await mount({ value: 'sensor.gone' });
        expect(field(el).title).toBe('sensor.gone');
    });

    it('has none on an empty field', async () => {
        const { el } = await mount();
        expect(field(el).hasAttribute('title')).toBe(false);
    });

    it('gives the name and id on each row, and none on the add button', async () => {
        const { el } = await mount({
            multiple: true,
            value: ['light.kitchen'],
        });
        const chip = el.shadowRoot!.querySelector<HTMLElement>('.entry')!;
        expect(chip.title).toBe('Kitchen Light\nlight.kitchen');
        expect(field(el).hasAttribute('title')).toBe(false);
    });
});

describe('ha-ws-entity-selector value contract', () => {
    // first, while the element is still undefined
    it('keeps a value set before the element is defined', async () => {
        const { el, changes } = insert();
        // what jQuery's .val(x) does
        el.value = 'sensor.gone';
        await import('./HaEntitySelector.js');
        // readable at once, not only after the first render
        expect(el.value).toBe('sensor.gone');
        await el.updateComplete;
        expect(el.value).toBe('sensor.gone');
        expect(field(el).textContent).toContain('sensor.gone');
        expect(changes).toEqual([]);
    });

    it('keeps and shows a value that is not among the items', async () => {
        const { el, changes } = await mount({ value: 'sensor.gone' });
        expect(el.value).toBe('sensor.gone');
        expect(field(el).textContent).toContain('sensor.gone');
        expect(changes).toEqual([]);
    });

    it('marks nothing as not found when any text is a value', async () => {
        const source = installFakeHaDataSource();
        source.set('server', 'entities', entities('light.kitchen'));
        const { el } = await mount({
            items: undefined,
            serverId: 'server',
            value: '^light\\.',
        });
        expect(el.shadowRoot!.querySelector('.not-found')).not.toBeNull();

        el.freeform = true;
        await el.updateComplete;

        expect(el.shadowRoot!.querySelector('.not-found')).toBeNull();
        expect(el.value).toBe('^light\\.');
    });

    // eslint-disable-next-line no-template-curly-in-string
    it.each(['{{payload.entity}}', 'light.{{topic}}', '${ROOM_LIGHT}'])(
        'does not mark %s, filled in at runtime, as not found',
        async (value) => {
            const source = installFakeHaDataSource();
            source.set('server', 'entities', entities(['light.kitchen']));
            const { el, changes } = await mount({
                items: undefined,
                serverId: 'server',
                value,
            });

            expect(el.shadowRoot!.querySelector('.not-found')).toBeNull();
            expect(el.value).toBe(value);
            expect(changes).toEqual([]);
        },
    );

    it('keeps an empty value', async () => {
        const { el, changes } = await mount({ value: '' });
        expect(el.value).toBe('');
        expect(changes).toEqual([]);
    });

    it('keeps a value the domain filter would not offer', async () => {
        const { el, changes } = await mount({
            value: 'lock.front_door',
            domain: 'light',
        });
        expect(el.value).toBe('lock.front_door');
        expect(field(el).textContent).toContain('Front Door');
        expect(changes).toEqual([]);
    });

    it('keeps the value when the items change', async () => {
        const { el, changes } = await mount({ value: 'light.kitchen' });
        el.items = [];
        await el.updateComplete;
        expect(el.value).toBe('light.kitchen');
        expect(changes).toEqual([]);
    });

    it('keeps an array of ids, unknown ones included', async () => {
        const value = ['sensor.gone', 'light.kitchen'];
        const { el, changes } = await mount({ multiple: true, value });
        expect(el.value).toBe(value);
        expect(chips(el)).toEqual(['sensor.gone', 'Kitchen Light']);
        expect(changes).toEqual([]);
    });

    it('does not turn an empty string into a list when multiple', async () => {
        const { el, changes } = await mount({ multiple: true, value: '' });
        expect(el.value).toBe('');
        expect(chips(el)).toEqual([]);
        expect(changes).toEqual([]);
    });
});

describe('ha-ws-entity-selector bound to a Node-RED field', () => {
    it('fires change on a user pick or clear, so Node-RED revalidates', async () => {
        const { el } = await mount({ value: 'light.kitchen' });
        let changed = 0;
        el.addEventListener('change', () => changed++);
        el.value = 'lock.front_door';
        await el.updateComplete;
        expect(changed).toBe(0);

        field(el).dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }),
        );

        expect(el.value).toBe('');
        expect(changed).toBe(1);
    });

    it("exposes Node-RED's input-error class as aria-invalid", async () => {
        const { el } = await mount();
        expect(field(el).getAttribute('aria-invalid')).toBeNull();
        el.classList.add('input-error');
        await Promise.resolve();
        await el.updateComplete;
        expect(field(el).getAttribute('aria-invalid')).toBe('true');
        el.classList.remove('input-error');
        await Promise.resolve();
        await el.updateComplete;
        expect(field(el).getAttribute('aria-invalid')).toBeNull();
    });
});

describe('ha-ws-entity-selector with a data source', () => {
    let fake: ReturnType<typeof installFakeHaDataSource>;

    beforeEach(() => {
        fake = installFakeHaDataSource();
        fake.set(
            'one',
            'entities',
            entities(['light.kitchen', 'Kitchen Light'], ['lock.front_door']),
        );
        fake.set('two', 'entities', entities(['sensor.other', 'Other']));
    });

    async function mountOn(
        serverId: string,
        props: Partial<HaEntitySelector> = {},
    ) {
        return mount({ items: undefined, serverId, ...props });
    }

    const shown = (el: HaEntitySelector, selector: string) =>
        el.shadowRoot!.querySelector(selector)?.textContent?.trim();

    it('names the value from the source, given only a server id', async () => {
        const { el } = await mountOn('one', { value: 'light.kitchen' });
        expect(shown(el, '#control .name')).toBe('Kitchen Light');
        expect(shown(el, '#control .detail')).toBe('light.kitchen');
        expect(shown(el, '.not-found')).toBeUndefined();
    });

    it('shows ids when the server is set to show ids', async () => {
        fake.setDisplayMode('one', 'entity', 'id');
        const { el } = await mountOn('one', { value: 'light.kitchen' });
        expect(shown(el, '#control .name')).toBe('light.kitchen');
        expect(shown(el, '#control .detail')).toBeUndefined();
    });

    it('keeps the value on a server change and marks an unknown id', async () => {
        const { el, changes } = await mountOn('one', {
            value: 'light.kitchen',
        });
        el.serverId = 'two';
        await el.updateComplete;
        expect(el.value).toBe('light.kitchen');
        expect(shown(el, '#control .name')).toBe('light.kitchen');
        expect(shown(el, '.not-found')).toBe('picker.notFound');
        expect(changes).toEqual([]);

        el.serverId = 'one';
        await el.updateComplete;
        expect(shown(el, '#control .name')).toBe('Kitchen Light');
        expect(shown(el, '.not-found')).toBeUndefined();
    });

    it('marks the unknown rows only', async () => {
        const { el } = await mountOn('one', {
            multiple: true,
            value: ['light.kitchen', 'sensor.gone'],
        });
        const marked = [
            ...el.shadowRoot!.querySelectorAll('.entry:has(.entry-remove)'),
        ].map((chip) => !!chip.querySelector('.not-found'));
        expect(marked).toEqual([false, true]);
    });

    it('gives no hint, and marks nothing, until data arrives', async () => {
        const { el, changes } = await mountOn('new', {
            value: 'light.kitchen',
        });
        expect(shown(el, '.status')).toBeUndefined();
        expect(shown(el, '.not-found')).toBeUndefined();
        expect(shown(el, '#control .name')).toBe('light.kitchen');

        fake.set(
            'new',
            'entities',
            entities(['light.kitchen', 'Kitchen Light']),
        );
        await el.updateComplete;
        expect(shown(el, '.status')).toBeUndefined();
        expect(shown(el, '#control .name')).toBe('Kitchen Light');
        expect(el.value).toBe('light.kitchen');
        expect(changes).toEqual([]);
    });

    it('does not mark values against a static list', async () => {
        const { el } = await mount({ value: 'sensor.gone', serverId: 'one' });
        expect(shown(el, '.not-found')).toBeUndefined();
    });

    it('says "no items", not "no data", for an empty static list', async () => {
        const { el } = await mount({ items: [] });
        expect(shown(el, '.placeholder')).toBe('picker.empty');
        expect(shown(el, '.status')).toBeUndefined();
    });

    it('takes a server id set before the element is defined', async () => {
        const { el } = insert(
            `<${TAG} server-id="one" value="light.kitchen"></${TAG}>`,
        );
        await el.updateComplete;
        expect(shown(el, '#control .name')).toBe('Kitchen Light');
    });

    it('listens only for the server it is on, while connected', async () => {
        const { el } = await mountOn('one');
        expect(fake.listenerCount('one', 'entities')).toBe(1);

        el.serverId = 'two';
        await el.updateComplete;
        expect(fake.listenerCount('one', 'entities')).toBe(0);
        expect(fake.listenerCount('two', 'entities')).toBe(1);

        el.remove();
        expect(fake.listenerCount('two', 'entities')).toBe(0);
    });
});
