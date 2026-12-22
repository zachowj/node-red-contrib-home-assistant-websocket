// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { FieldSection, FieldValue } from '../../utils/field-schema.js';
import type { HaFieldForm } from './HaFieldForm.js';

beforeAll(() => {
    installRedTranslate();
    // the select's listbox watches its size; jsdom has no layout
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
});

afterEach(() => {
    document.body.innerHTML = '';
});

const schema: FieldSection[] = [
    {
        label: '',
        fields: [
            {
                name: 'brightness',
                label: 'Brightness',
                selector: { number: { min: 0, max: 255 } },
            },
            {
                name: 'transition',
                label: 'Transition',
                required: true,
                selector: { number: {} },
            },
            {
                name: 'effect',
                label: 'Effect',
                selector: { something_new: {} },
            },
        ],
    },
];

async function mount(
    value: FieldValue = {},
    fieldSchema: FieldSection[] = schema,
) {
    await import('./HaFieldForm.js');
    const el = document.createElement('ha-ws-field-form') as HaFieldForm;
    const changes: FieldValue[] = [];
    el.addEventListener('change', (e) =>
        changes.push((e as CustomEvent).detail.value),
    );
    el.schema = fieldSchema;
    el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const includeBox = (name: string) =>
        el.shadowRoot!.querySelector<HTMLInputElement>(`#include-${name}`);
    const controls = () =>
        Array.from(
            el.shadowRoot!.querySelectorAll(
                '.control:not(.off) [data-control]',
            ),
        ).map((c) => (c as HTMLElement).dataset.control);
    return { el, changes, includeBox, controls };
}

describe('ha-ws-field-form', () => {
    it('shows required fields and disables unincluded optional ones', async () => {
        const { el, controls, includeBox } = await mount();
        expect(controls()).toEqual(['transition']);
        const off = el.shadowRoot!.querySelectorAll('.control.off');
        expect(off.length).toBeGreaterThan(0);
        off.forEach((c) => expect(c.hasAttribute('inert')).toBe(true));
        expect(includeBox('brightness')).not.toBeNull();
        expect(includeBox('transition')).toBeNull();
    });

    describe('an emptied or invalid number box', () => {
        const type = (el: HaFieldForm, name: string, value: unknown) =>
            el
                .shadowRoot!.querySelector(`[data-control="${name}"]`)!
                .dispatchEvent(
                    new CustomEvent('value-changed', {
                        detail: { value },
                        bubbles: true,
                        composed: true,
                    }),
                );

        it('drops a required field when emptied', async () => {
            const { el, changes } = await mount({
                transition: { type: 'value', value: 3 },
            });
            type(el, 'transition', '');
            expect(changes).toEqual([{}]);
        });

        it('sends nothing for an emptied optional field', async () => {
            const { el, changes } = await mount({
                brightness: { type: 'value', value: 3 },
            });
            type(el, 'brightness', '');
            type(el, 'brightness', undefined);
            expect(changes).toEqual([]);
        });

        it('ignores text that is not a number', async () => {
            const { el, changes } = await mount({
                brightness: { type: 'value', value: 3 },
            });
            type(el, 'brightness', 'abc');
            expect(changes).toEqual([]);
        });

        it('stores a typed number as a number', async () => {
            const { el, changes } = await mount({
                brightness: { type: 'value', value: 3 },
            });
            type(el, 'brightness', '42');
            expect(changes.at(-1)).toEqual({
                brightness: { type: 'value', value: 42 },
            });
        });
    });

    it('fires nothing when the host sets the value', async () => {
        const { el, changes, controls } = await mount();
        el.value = { brightness: { type: 'value', value: 5 } };
        await el.updateComplete;
        expect(controls()).toContain('brightness');
        expect(changes).toEqual([]);
    });

    it('ticks a field with its starting value and unticks it again', async () => {
        const { el, changes, includeBox } = await mount();
        const box = includeBox('brightness')!;
        box.checked = true;
        box.dispatchEvent(new Event('change'));
        expect(changes.at(-1)).toEqual({
            brightness: { type: 'value', value: 0 },
        });
        await el.updateComplete;

        includeBox('brightness')!.checked = false;
        includeBox('brightness')!.dispatchEvent(new Event('change'));
        expect(changes.at(-1)).toEqual({});
    });

    it('brings back the typed value when ticked again', async () => {
        const { el, changes, includeBox } = await mount({
            brightness: { type: 'value', value: 99 },
        });
        includeBox('brightness')!.checked = false;
        includeBox('brightness')!.dispatchEvent(new Event('change'));
        await el.updateComplete;
        includeBox('brightness')!.checked = true;
        includeBox('brightness')!.dispatchEvent(new Event('change'));
        expect(changes.at(-1)).toEqual({
            brightness: { type: 'value', value: 99 },
        });
    });

    it('starts a field with no fixed widget on JSONata', async () => {
        const { changes, includeBox } = await mount();
        includeBox('effect')?.dispatchEvent(new Event('change'));
        // no selector widget but an unknown selector still has a checkbox
        const box = includeBox('effect')!;
        box.checked = true;
        box.dispatchEvent(new Event('change'));
        expect(changes.at(-1)).toEqual({
            effect: { type: 'jsonata', value: '' },
        });
    });

    it('shows the first option in an unticked select and keeps the entry out', async () => {
        const modes: FieldSection[] = [
            {
                label: '',
                fields: [
                    {
                        name: 'mode',
                        label: 'Mode',
                        selector: { select: { options: ['heat', 'cool'] } },
                    },
                ],
            },
        ];
        const { el, changes, includeBox } = await mount({}, modes);
        const select = () =>
            el.shadowRoot!.querySelector('ha-ws-select') as HTMLElement & {
                value: string;
            };
        expect(select().value).toBe('heat');
        expect(changes).toEqual([]);
        expect(el.value).toEqual({});

        includeBox('mode')!.checked = true;
        includeBox('mode')!.dispatchEvent(new Event('change'));
        expect(changes.at(-1)).toEqual({
            mode: { type: 'value', value: 'heat' },
        });
    });

    it('shows the first option in an unticked select that was last on a source', async () => {
        const modes: FieldSection[] = [
            {
                label: '',
                fields: [
                    {
                        name: 'mode',
                        label: 'Mode',
                        selector: { select: { options: ['heat', 'cool'] } },
                    },
                ],
            },
        ];
        const { el, includeBox } = await mount(
            { mode: { type: 'msg', value: 'payload.mode' } },
            modes,
        );
        includeBox('mode')!.checked = false;
        includeBox('mode')!.dispatchEvent(new Event('change'));
        await el.updateComplete;
        const select = el.shadowRoot!.querySelector('ha-ws-select') as
            (HTMLElement & { value: string }) | null;
        expect(select?.value).toBe('heat');

        includeBox('mode')!.checked = true;
        includeBox('mode')!.dispatchEvent(new Event('change'));
        expect(el.value).toEqual({
            mode: { type: 'msg', value: 'payload.mode' },
        });
    });

    it('swaps to a source and restores the fixed value on the way back', async () => {
        const { el, changes } = await mount({
            transition: { type: 'value', value: 3 },
        });
        const select = el.shadowRoot!.querySelector(
            '.control:not(.off) ha-ws-select',
        )!;
        select.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'msg' },
                bubbles: true,
            }),
        );
        expect(changes.at(-1)).toEqual({
            transition: { type: 'msg', value: '' },
        });
        await el.updateComplete;

        const typed = el.shadowRoot!.querySelector(
            '.control:not(.off) ha-ws-typed-input',
        )!;
        typed.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { type: 'value', value: '' },
                bubbles: true,
            }),
        );
        expect(changes.at(-1)).toEqual({
            transition: { type: 'value', value: 3 },
        });
    });

    it('keeps stored entries the schema does not list', async () => {
        const { el, includeBox } = await mount({
            gone: { type: 'value', value: 1 },
        });
        const box = includeBox('brightness')!;
        box.checked = true;
        box.dispatchEvent(new Event('change'));
        expect(el.value).toMatchObject({ gone: { type: 'value', value: 1 } });
    });

    it('ticks a dropdown on its first option and keeps it cleared after', async () => {
        const { el, changes, includeBox } = await mount();
        el.schema = [
            {
                label: '',
                fields: [
                    {
                        name: 'type',
                        label: 'Type',
                        selector: { select: { options: ['daily', 'hourly'] } },
                    },
                ],
            },
        ];
        await el.updateComplete;
        const box = includeBox('type')!;
        box.checked = true;
        box.dispatchEvent(new Event('change'));
        expect(changes.at(-1)).toEqual({
            type: { type: 'value', value: 'daily' },
        });
        await el.updateComplete;
        box.checked = false;
        box.dispatchEvent(new Event('change'));
        await el.updateComplete;
        expect(el.value).toEqual({});
    });

    it('emits free text from a select with custom_value', async () => {
        const { el, changes } = await mount({
            mode: { type: 'value', value: '' },
        });
        el.schema = [
            {
                label: '',
                fields: [
                    {
                        name: 'mode',
                        label: 'Mode',
                        selector: {
                            select: { custom_value: true, options: ['a'] },
                        },
                    },
                ],
            },
        ];
        await el.updateComplete;
        const box = el.shadowRoot!.querySelector(
            '.control:not(.off) ha-ws-combobox',
        )!;
        box.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'typed' },
                bubbles: true,
            }),
        );
        expect(changes.at(-1)).toEqual({
            mode: { type: 'value', value: 'typed' },
        });
    });
});
