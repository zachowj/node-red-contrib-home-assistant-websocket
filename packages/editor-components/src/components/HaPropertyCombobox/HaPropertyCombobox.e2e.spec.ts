import './HaPropertyCombobox.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { setHaDataSource } from '../../data/ha-data-source.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { HaPropertyCombobox } from './HaPropertyCombobox.js';

const PATHS = ['state', 'attributes.brightness', 'attributes.friendly_name'];

async function mount(props: Partial<HaPropertyCombobox> = {}) {
    const el = document.createElement(
        'ha-ws-property-combobox',
    ) as HaPropertyCombobox;
    el.label = 'Property';
    Object.assign(el, props);
    document.body.append(el);
    await el.updateComplete;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    const combobox = el.shadowRoot!.querySelector('ha-ws-combobox')!;
    await combobox.updateComplete;
    const input = combobox.shadowRoot!.querySelector('input')!;
    const options = () =>
        [...combobox.shadowRoot!.querySelectorAll('[role="option"]')].map(
            (option) => option.textContent!.trim(),
        );
    // the empty notice shows in place of the placeholder
    const hint = () => input.placeholder;
    const open = async () => {
        input.focus();
        await userEvent.keyboard('{ArrowDown}');
    };
    return { el, combobox, input, events, options, hint, open };
}

/** Focus the input and type over its text. */
async function type(input: HTMLInputElement, text: string) {
    input.focus();
    input.select();
    await userEvent.keyboard(text);
}

afterEach(() => {
    document.body.innerHTML = '';
    setHaDataSource(undefined);
});

describe('ha-ws-property-combobox', () => {
    it('suggests the paths of a supplied list that match', async () => {
        const { input, options, hint } = await mount({ items: PATHS });
        expect(input.getAttribute('aria-label')).toBe('Property');
        expect(hint()).toBe('');

        await type(input, 'bright');

        await expect.poll(options).toEqual(['attributes.brightness']);
    });

    it('accepts any typed path', async () => {
        const { el, input, events } = await mount({ items: PATHS });

        await type(input, 'attributes.not.there{Enter}');

        expect(el.value).toBe('attributes.not.there');
        expect(events).toEqual(['attributes.not.there']);
    });

    it('takes a picked suggestion', async () => {
        const { el, events, options, open } = await mount({ items: PATHS });
        await open();
        await expect.poll(options).toEqual(PATHS);

        await userEvent.keyboard('{ArrowDown}{Enter}');

        expect(el.value).toBe('state');
        expect(events).toEqual(['state']);
    });

    it('fires change on the host, which Node-RED validates on', async () => {
        const { el, input } = await mount({ items: PATHS });
        const seen: unknown[] = [];
        el.addEventListener('change', () => seen.push(el.value));

        await type(input, 'state{Enter}');

        expect(seen).toEqual(['state']);
    });

    it('suggests the paths of the server, or of one of its entities', async () => {
        const fake = installFakeHaDataSource();
        fake.setProperties('s1', PATHS);
        fake.setProperties('s1', ['state'], 'light.a');
        const { el, options, open } = await mount({ serverId: 's1' });

        await open();
        await expect.poll(options).toEqual(PATHS);

        el.entityId = 'light.a';
        await expect.poll(options).toEqual(['state']);
    });

    it('fills in when the data arrives', async () => {
        const fake = installFakeHaDataSource();
        const { el, combobox, input, options, hint, open } = await mount({
            serverId: 's1',
        });
        const described = () => {
            const id = input.getAttribute('aria-describedby');
            return id
                ? combobox.shadowRoot!.getElementById(id)!.textContent!.trim()
                : '';
        };
        expect(hint()).toBe('');
        expect(described()).toBe('');
        await open();

        fake.setProperties('s1', PATHS);
        fake.set('s1', 'entities', {});

        await expect.poll(options).toEqual(PATHS);
        await expect.poll(hint).toBe('');
        await expect.poll(described).toBe('');

        el.remove();
        expect(fake.listenerCount('s1', 'entities')).toBe(0);
    });

    it('shows a chevron when there is a list to open', async () => {
        const { combobox } = await mount({ items: PATHS });

        expect(combobox.shadowRoot!.querySelector('.chevron')).not.toBeNull();
    });

    it('says when a supplied list has nothing to suggest', async () => {
        const { hint, combobox } = await mount({ items: [] });

        expect(hint()).toBe('No items available.');
        expect(combobox.shadowRoot!.querySelector('.chevron')).toBeNull();
    });

    it('takes its name from the row label and describes its errors', async () => {
        const { el, input, combobox } = await mount({
            items: PATHS,
            error: 'Required.',
            helper: 'Such as state.',
            required: true,
        });

        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-required')).toBe('true');
        const id = input.getAttribute('aria-describedby')!;
        expect(
            combobox.shadowRoot!.getElementById(id)!.textContent!.trim(),
        ).toBe('Required. Such as state.');

        await userEvent.click(el.shadowRoot!.querySelector('label')!);
        expect(combobox.shadowRoot!.activeElement).toBe(input);
    });

    it('shows no chevron without a list or a server', async () => {
        const el = document.createElement('ha-ws-property-combobox');
        document.body.append(el);
        await el.updateComplete;
        const combobox = el.shadowRoot!.querySelector('ha-ws-combobox')!;
        await combobox.updateComplete;
        expect(combobox.shadowRoot!.querySelector('.chevron')).toBeNull();
    });

    it('keeps typed text when there is no list', async () => {
        const { input, events } = await mount();
        await type(input, 'custom{Tab}');
        expect(events).toEqual(['custom']);
    });

    describe('with items that have a name', () => {
        const entry = (value: string, label: string) => ({
            value,
            label,
            description: value,
        });
        async function mountNamed(value: string) {
            const el = document.createElement('ha-ws-property-combobox');
            el.items = [
                entry('e1', 'Attic'),
                entry('e2', 'Garage'),
                entry('e3', 'Same'),
                entry('e4', 'Same'),
            ];
            el.value = value;
            const events: string[] = [];
            el.addEventListener('value-changed', (e) =>
                events.push((e as CustomEvent).detail.value),
            );
            document.body.append(el);
            await el.updateComplete;
            const combobox = el.shadowRoot!.querySelector('ha-ws-combobox')!;
            await combobox.updateComplete;
            const input = combobox.shadowRoot!.querySelector('input')!;
            const type = async (text: string) => {
                input.focus();
                input.select();
                await userEvent.keyboard(`${text}{Tab}`);
            };
            const options = () =>
                combobox.shadowRoot!.querySelectorAll('[role="option"]').length;
            return { el, events, input, type, options };
        }

        it('stores the value of a name typed in full', async () => {
            const { events, input, type } = await mountNamed('e2');
            await type('attic');
            expect(events).toEqual(['e1']);
            await expect.poll(() => input.value).toBe('e1');
            // the name of the stored value brings the value back
            await type('Attic');
            expect(events).toEqual(['e1']);
            await expect.poll(() => input.value).toBe('e1');
        });

        it('keeps text that names no item, or more than one', async () => {
            const { events, type } = await mountNamed('');
            await type('custom');
            await type('Same');
            expect(events).toEqual(['custom', 'Same']);
        });

        it('keeps a typed value that is also a name', async () => {
            const { el, events, type } = await mountNamed('');
            el.items = [entry('e1', 'Attic'), entry('e2', 'e1')];
            await el.updateComplete;
            await type('e1');
            expect(events).toEqual(['e1']);
        });

        it('leaves a stored name alone until the user types', async () => {
            const { events, input } = await mountNamed('Attic');
            input.focus();
            await userEvent.keyboard('{Tab}');
            expect(events).toEqual([]);
        });

        it('lists every item on opening, and filters on typing', async () => {
            const { input, options } = await mountNamed('e2');
            await userEvent.click(input);
            await expect.poll(options).toBe(4);
            input.select();
            await userEvent.keyboard('gar');
            await expect.poll(options).toBe(1);
        });
    });
});
