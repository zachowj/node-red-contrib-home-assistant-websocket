import './NRTypedInput.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { NRTypedInput } from './NRTypedInput.js';

async function mount(type: string, value: string) {
    const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
    el.types = ['str', 'num', 'bool'];
    el.type = type;
    el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail),
    );
    return { el, events };
}

async function pick(el: NRTypedInput, selector: string, value: string) {
    const select = el.shadowRoot!.querySelector(selector)!;
    await userEvent.click(select.shadowRoot!.querySelector('button')!);
    const option = () =>
        select.shadowRoot!.querySelector(`[data-value="${value}"]`);
    await expect.poll(option).not.toBeNull();
    await userEvent.click(option()!);
}

afterEach(() => {
    document.body.innerHTML = '';
});

const part = <T extends HTMLElement>(el: Element, selector: string) =>
    el.shadowRoot!.querySelector<T>(selector)!;

describe('ha-ws-typed-input user picks', () => {
    it('replaces an unavailable type, which then is gone', async () => {
        const { el, events } = await mount('gone', 'x');
        await pick(el, 'ha-ws-select.type-select', 'str');
        await el.updateComplete;
        expect(events).toEqual([{ type: 'str', value: 'x' }]);
        const select = part<HTMLElement & { items: { value: string }[] }>(
            el,
            'ha-ws-select.type-select',
        );
        expect(select.items.map((i) => i.value)).toEqual([
            'str',
            'num',
            'bool',
        ]);
    });

    it('picks milliseconds, stored as an empty value', async () => {
        const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
        el.types = ['date'];
        el.type = 'date';
        el.value = 'iso';
        document.body.append(el);
        await el.updateComplete;
        await pick(el, 'ha-ws-select.option-select', '');
        expect(el.value).toBe('');
    });

    it('keeps the other options of a multiple type', async () => {
        const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
        el.types = [
            {
                value: 'days',
                label: 'days',
                multiple: true,
                hasValue: false,
                options: [{ value: 'mon' }, { value: 'tue' }],
            },
        ];
        el.type = 'days';
        el.value = 'mon,gone';
        document.body.append(el);
        await el.updateComplete;
        const boxes = el.shadowRoot!.querySelectorAll('input');
        await userEvent.click(boxes[1]);
        expect(el.value).toBe('mon,gone,tue');
    });
});

describe('ha-ws-typed-input focus and states', () => {
    it('focuses the value control, without opening anything', async () => {
        const { el } = await mount('str', 'x');
        el.focus();
        expect(el.shadowRoot!.activeElement).toBe(part(el, 'input#input'));
    });

    it('focuses something for a type with no value', async () => {
        const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
        el.types = [{ value: 'entity', label: 'entity', hasValue: false }];
        el.type = 'entity';
        document.body.append(el);
        await el.updateComplete;
        el.focus();
        expect(el.shadowRoot!.activeElement).toBe(part(el, '.type-select'));
    });

    it('fills the whole box with the type of a type with no value', async () => {
        const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
        el.style.width = '300px';
        el.types = [
            { value: 'entity', label: 'entity', hasValue: false },
            'str',
        ];
        el.type = 'entity';
        document.body.append(el);
        await el.updateComplete;
        const box = part(el, '.typed-input-container').getBoundingClientRect();
        const select = part(el, 'ha-ws-select.type-select');
        const button = select.shadowRoot!.querySelector('button')!;
        // inside the box's 1px border
        expect(button.getBoundingClientRect().width).toBe(box.width - 2);
    });

    it('shows a dropdown arrow where the options are the value', async () => {
        const { el } = await mount('bool', 'true');
        const arrow = part(
            el,
            'ha-ws-select.option-select',
        ).shadowRoot!.querySelector('.arrow')!;
        expect(arrow.getBoundingClientRect().width).toBeGreaterThan(0);
    });

    // a button's focus outline is its own box, so it must reach the edges
    it('has its type button flush with the box', async () => {
        const { el } = await mount('str', 'x');
        const box = part(el, '.typed-input-container').getBoundingClientRect();
        const button = part(el, 'ha-ws-select.type-select')
            .shadowRoot!.querySelector('button')!
            .getBoundingClientRect();
        expect(button.left).toBe(box.left + 1);
        expect(button.top).toBe(box.top + 1);
        expect(button.bottom).toBe(box.bottom - 1);
    });

    it("passes the host's invalid and required state to its input", async () => {
        const { el } = await mount('str', 'x');
        const input = part(el, 'input#input');
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute('aria-required', 'true');
        await el.updateComplete;
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-required')).toBe('true');
        el.removeAttribute('aria-invalid');
        el.classList.add('input-error');
        await el.updateComplete;
        expect(input.getAttribute('aria-invalid')).toBe('true');
    });

    it("completes keys from the stored value's context store", async () => {
        const red = (window as unknown as { RED: Record<string, unknown> }).RED;
        const urls: string[] = [];
        red.settings = {
            context: { stores: ['default', 'memory'], default: 'default' },
        };
        red.editor = { getEditStack: () => [{ z: 'f1' }] };
        const keys: Record<string, string[]> = { '': ['a'], a: ['b', 'c d'] };
        (window as { jQuery?: unknown }).jQuery = {
            getJSON: (url: string) => {
                urls.push(url);
                const parent = url.split('?')[0].split('/')[3];
                return Promise.resolve({
                    memory: {
                        keys: (keys[parent] ?? []).map((key) => ({ key })),
                    },
                });
            },
        };
        const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
        el.types = ['flow'];
        el.type = 'flow';
        el.value = '#:(memory)::a';
        document.body.append(el);
        await el.updateComplete;
        el.focus();
        await userEvent.keyboard('{ArrowDown}');
        const listed = () =>
            [
                ...el
                    .shadowRoot!.querySelector('ha-ws-combobox')!
                    .shadowRoot!.querySelectorAll('[role="option"]'),
            ].map((option) => option.textContent!.trim());
        await expect.poll(listed).toEqual(['a', 'a.b', 'a["c d"]']);
        expect(urls).toEqual([
            'context/flow/f1/?store=memory&keysOnly',
            'context/flow/f1/a?store=memory&keysOnly',
        ]);
        delete red.settings;
        delete red.editor;
        delete (window as { jQuery?: unknown }).jQuery;
    });

    it('marks the option select of a type without a text value', async () => {
        const { el } = await mount('bool', 'true');
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute('aria-required', 'true');
        await el.updateComplete;
        const select = part(el, 'ha-ws-select.option-select');
        const button = () => select.shadowRoot!.querySelector('button')!;
        await expect
            .poll(() => button().getAttribute('aria-invalid'))
            .toBe('true');
        expect(button().getAttribute('aria-required')).toBe('true');
    });

    it('stores a context store with the typed key', async () => {
        const red = (window as unknown as { RED: Record<string, unknown> }).RED;
        red.settings = {
            context: { stores: ['default', 'memory'], default: 'default' },
        };
        const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
        el.types = ['flow', 'str'];
        el.type = 'flow';
        el.value = '#:(memory)::a';
        document.body.append(el);
        await el.updateComplete;
        const input = part<HTMLInputElement>(el, 'input#input');
        expect(input.value).toBe('a');
        input.focus();
        input.select();
        await userEvent.keyboard('b');
        expect(el.value).toBe('#:(memory)::b');
        delete red.settings;
    });
});

describe('ha-ws-typed-input events from its selects', () => {
    it('fires one {type, value} event for a picked type', async () => {
        const { el, events } = await mount('str', 'x');
        await pick(el, 'ha-ws-select.type-select', 'num');
        await el.updateComplete;
        expect(events).toEqual([{ type: 'num', value: 'x' }]);
    });

    it('fires one {type, value} event for a picked option', async () => {
        const { el, events } = await mount('bool', 'true');
        await pick(el, 'ha-ws-select.option-select', 'false');
        await el.updateComplete;
        expect(events).toEqual([{ type: 'bool', value: 'false' }]);
    });
});

describe('ha-ws-typed-input validation message', () => {
    it('is shown on focus, not before', async () => {
        const { el } = await mount('num', 'abc');
        const message = part(el, '.error-tooltip');
        expect(getComputedStyle(message).visibility).toBe('hidden');

        part(el, 'input#input').focus();
        expect(getComputedStyle(message).visibility).toBe('visible');
    });
});

describe('ha-ws-typed-input tooltip', () => {
    const long = 'a value far too long to fit in such a narrow input';

    async function mountNarrow(
        types: NRTypedInput['types'],
        value: string,
        width = '160px',
    ) {
        const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
        el.types = types;
        el.type = typeof types[0] === 'string' ? types[0] : types[0].value;
        el.value = value;
        el.style.width = width;
        document.body.append(el);
        await el.updateComplete;
        return el;
    }

    async function hover(target: HTMLElement) {
        await userEvent.hover(target);
        return target.title;
    }

    const combobox = (el: NRTypedInput) =>
        part(el, 'ha-ws-combobox').shadowRoot!.querySelector('input')!;

    it('names a value that is cut off', async () => {
        const el = await mountNarrow(['str'], long);
        expect(await hover(part(el, 'input#input'))).toBe(long);
    });

    it('has none for a value that fits', async () => {
        const el = await mountNarrow(['str'], 'ok', '300px');
        expect(await hover(part(el, 'input#input'))).toBe('');
    });

    it('follows what the user typed', async () => {
        const el = await mountNarrow(['str'], 'ok');
        await userEvent.fill(part(el, 'input#input'), long);
        await el.updateComplete;
        expect(await hover(part(el, 'input#input'))).toBe(long);
    });

    it('names a cut off value that has suggestions', async () => {
        const el = await mountNarrow(['msg'], long);
        expect(await hover(combobox(el))).toBe(long);
    });

    it('has none for a fitting value that has suggestions', async () => {
        const el = await mountNarrow(['msg'], 'ok', '300px');
        expect(await hover(combobox(el))).toBe('');
    });

    it('never shows a password, also while it is visible', async () => {
        const el = await mountNarrow(['cred'], long);
        expect(await hover(part(el, 'input#input'))).toBe('');

        await userEvent.click(part(el, '.cred-btn'));
        await el.updateComplete;
        expect(part<HTMLInputElement>(el, 'input#input').type).toBe('text');
        expect(await hover(part(el, 'input#input'))).toBe('');
    });

    it('names a value label that is cut off', async () => {
        const el = await mountNarrow(
            [
                {
                    value: 'custom',
                    label: 'custom',
                    valueLabel: (container, value) => {
                        container.textContent = value;
                    },
                },
            ],
            long,
        );
        expect(await hover(part(el, '.value-label-container'))).toBe(long);
    });
});
