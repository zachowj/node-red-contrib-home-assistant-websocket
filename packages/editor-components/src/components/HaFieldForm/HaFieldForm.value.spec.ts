// @vitest-environment jsdom
/* eslint-disable camelcase -- Home Assistant's wire format */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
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

describe('a list text field holding a single value', () => {
    const chats: FieldSection[] = [
        {
            label: '',
            fields: [
                {
                    name: 'chat_id',
                    label: 'Chat ID',
                    required: true,
                    selector: { text: { multiple: true } },
                },
            ],
        },
    ];

    it.each([
        ['a number', 123, ['123']],
        ['a string', 'abc', ['abc']],
        ['nothing', '', []],
    ])('shows %s and keeps it as stored', async (_, value, shown) => {
        const entries = { chat_id: { type: 'value', value } };
        const { el, changes } = await mount(entries, chats);
        const list = el.shadowRoot!.querySelector<Updating>('ha-ws-text-list')!;
        await list.updateComplete;
        const editable = list.shadowRoot!.querySelector<Updating>(
            'ha-ws-editable-list',
        )!;
        await editable.updateComplete;
        const boxes = [
            ...editable.shadowRoot!.querySelectorAll<Updating>(
                'ha-ws-text-field',
            ),
        ];
        for (const box of boxes) await box.updateComplete;
        expect(
            boxes.map((box) => box.shadowRoot!.querySelector('input')!.value),
        ).toEqual(shown);
        expect(el.value).toEqual(entries);
        expect(changes).toEqual([]);
    });

    it('keeps its row, and the focus in it, when the form renders again', async () => {
        const { el } = await mount(
            { chat_id: { type: 'value', value: 'abc' } },
            chats,
        );
        const list = el.shadowRoot!.querySelector<Updating>('ha-ws-text-list')!;
        const settle = async () => {
            await el.updateComplete;
            await list.updateComplete;
            await list.shadowRoot!.querySelector<Updating>(
                'ha-ws-editable-list',
            )!.updateComplete;
        };
        const field = () =>
            list
                .shadowRoot!.querySelector('ha-ws-editable-list')!
                .shadowRoot!.querySelector('ha-ws-text-field')!;
        await settle();
        const before = field();
        before.shadowRoot!.querySelector('input')!.focus();

        el.dataKeys = [];
        await settle();

        expect(field()).toBe(before);
        expect(before.shadowRoot!.activeElement).toBe(
            before.shadowRoot!.querySelector('input'),
        );
        // jsdom trips over focus left behind in a removed tree
        before.shadowRoot!.querySelector('input')!.blur();
    });
});

type Updating = HTMLElement & { updateComplete: Promise<boolean> };

async function openMedia(value: FieldValue, schema: FieldSection[]) {
    const mounted = await mount(value, schema);
    const { el } = mounted;
    const list = () =>
        el.shadowRoot!.querySelector<Updating>('ha-ws-media-list');
    const editable = () =>
        list()!.shadowRoot!.querySelector<Updating>('ha-ws-editable-list')!;
    const settle = async () => {
        await el.updateComplete;
        await list()?.updateComplete;
        if (!list()?.shadowRoot!.querySelector('ha-ws-editable-list')) return;
        await editable().updateComplete;
        for (const row of rows()) await row.updateComplete;
    };
    const rows = () => [
        ...editable().shadowRoot!.querySelectorAll<Updating>(
            'ha-ws-media-field',
        ),
    ];
    const boxes = () =>
        rows().map((row) =>
            [...row.shadowRoot!.querySelectorAll('input')].map(
                (input) => input.value,
            ),
        );
    const type = async (row: number, key: string, text: string) => {
        const input =
            rows()[row].shadowRoot!.querySelectorAll('input')[
                key === 'media_content_id' ? 0 : 1
            ];
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await settle();
    };
    /** Clicks the first button of the list that matches. */
    const click = async (selector: '.add' | '.remove') => {
        editable()
            .shadowRoot!.querySelector<HTMLButtonElement>(selector)!
            .click();
        await settle();
    };
    await settle();
    return {
        ...mounted,
        list,
        editable,
        rows,
        boxes,
        settle,
        type,
        click,
    };
}

describe('a media field that takes several values', () => {
    const files: FieldSection[] = [
        {
            label: '',
            fields: [
                {
                    name: 'attachments',
                    label: 'Attachments',
                    selector: { media: { multiple: true } },
                },
            ],
        },
    ];
    const first = {
        media_content_id: 'a',
        media_content_type: 'image/png',
        metadata: { title: 'A' },
    };
    const second = {
        media_content_id: 'b',
        media_content_type: 'image/jpeg',
    };
    const stored = (value: unknown): FieldValue => ({
        attachments: { type: 'value', value },
    });

    it('shows one row per stored value and changes nothing', async () => {
        const value = stored([first, second]);
        const { el, boxes, changes } = await openMedia(value, files);
        expect(boxes()).toEqual([
            ['a', 'image/png'],
            ['b', 'image/jpeg'],
        ]);
        expect(el.value).toEqual(value);
        expect(changes).toEqual([]);
    });

    it('shows a stored single object as one row and keeps it', async () => {
        const value = stored(first);
        const { el, boxes, changes } = await openMedia(value, files);
        expect(boxes()).toEqual([['a', 'image/png']]);
        expect(el.value).toEqual(value);
        expect(changes).toEqual([]);
    });
});

describe('editing a media list', () => {
    const files: FieldSection[] = [
        {
            label: '',
            fields: [
                {
                    name: 'attachments',
                    label: 'Attachments',
                    selector: { media: { multiple: true } },
                },
            ],
        },
    ];
    const first = {
        media_content_id: 'a',
        media_content_type: 'image/png',
        metadata: { title: 'A' },
    };
    const second = {
        media_content_id: 'b',
        media_content_type: 'image/jpeg',
    };
    const stored = (value: unknown): FieldValue => ({
        attachments: { type: 'value', value },
    });
    const open = (value: FieldValue) => openMedia(value, files);
    const sent = (changes: FieldValue[]) => changes.at(-1)?.attachments?.value;

    it('adds, edits and removes rows and stores a list', async () => {
        const { changes, rows, type, click } = await open(stored([first]));
        await click('.add');
        await type(1, 'media_content_id', 'b');
        await type(1, 'media_content_type', 'image/jpeg');
        expect(sent(changes)).toEqual([first, second]);

        await click('.remove');
        expect(sent(changes)).toEqual([second]);
        expect(rows()).toHaveLength(1);
    });

    it('stores a list after an edit to a single object', async () => {
        const { changes, type } = await open(stored(first));
        await type(0, 'media_content_id', 'c');
        expect(sent(changes)).toEqual([{ ...first, media_content_id: 'c' }]);
    });

    it('labels the boxes with the field and row number', async () => {
        const { rows } = await open(stored([first, second]));
        expect(
            rows().map((row) =>
                [...row.shadowRoot!.querySelectorAll('input')].map((input) =>
                    input.getAttribute('aria-label'),
                ),
            ),
        ).toEqual([
            [
                'Attachments 1: Media content ID',
                'Attachments 1: Media content type',
            ],
            [
                'Attachments 2: Media content ID',
                'Attachments 2: Media content type',
            ],
        ]);
    });

    const tick = async (el: HaFieldForm, checked: boolean) => {
        const box = el.shadowRoot!.querySelector<HTMLInputElement>(
            '#include-attachments',
        )!;
        box.checked = checked;
        box.dispatchEvent(new Event('change'));
        await el.updateComplete;
    };

    it('starts a ticked field with no rows', async () => {
        const { el, changes, boxes, settle } = await open({});
        await tick(el, true);
        await settle();
        expect(sent(changes)).toEqual([]);
        expect(boxes()).toEqual([]);
    });

    it('brings the rows back after unticking and ticking', async () => {
        const { el, changes, boxes, settle } = await open(
            stored([first, second]),
        );
        await tick(el, false);
        await tick(el, true);
        await settle();
        expect(sent(changes)).toEqual([first, second]);
        expect(boxes()).toHaveLength(2);
    });

    it('brings the rows back from a JSONata expression', async () => {
        const { el, changes, boxes, settle } = await open(
            stored([first, second]),
        );
        const from = (selector: string, detail: object) =>
            el
                .shadowRoot!.querySelector(selector)!
                .dispatchEvent(
                    new CustomEvent('value-changed', { detail, bubbles: true }),
                );
        from('ha-ws-select', { value: 'jsonata' });
        await el.updateComplete;
        expect(sent(changes)).toBe('');
        from('ha-ws-typed-input', { type: 'value', value: '' });
        await settle();
        expect(sent(changes)).toEqual([first, second]);
        expect(boxes()).toHaveLength(2);
    });

    it.each([
        ['a string', 'media-source://x.mp3'],
        ['a list of strings', ['media-source://x.mp3']],
        ['a list holding a list', [[first]]],
        ['a number', 5],
    ])('shows %s read-only and keeps it', async (_, value) => {
        const { el, changes, list } = await open(stored(value));
        const field =
            list()!.shadowRoot!.querySelector<HTMLElement>(
                'ha-ws-media-field',
            )!;
        const shown = field.shadowRoot!.querySelector('textarea')!;
        expect(shown.readOnly).toBe(true);
        expect(JSON.parse(shown.value)).toEqual(value);
        expect(field.shadowRoot!.querySelector('input')).toBeNull();
        expect(
            list()!.shadowRoot!.querySelector('ha-ws-editable-list'),
        ).toBeNull();
        expect(el.value).toEqual(stored(value));
        expect(changes).toEqual([]);
    });
});

describe('a config entry field', () => {
    const entrySchema: FieldSection[] = [
        {
            label: '',
            fields: [
                {
                    name: 'entry',
                    label: 'Entry',
                    required: true,
                    selector: { config_entry: { integration: 'hue' } },
                },
            ],
        },
    ];

    it('shows the title of the stored entry once the entries arrive', async () => {
        const fake = installFakeHaDataSource();
        const { el, changes } = await mount(
            { entry: { type: 'value', value: 'e1' } },
            entrySchema,
        );
        el.serverId = 's1';
        await el.updateComplete;
        const box = el.shadowRoot!.querySelector('ha-ws-property-combobox')!;
        expect(box.helper).toBe('');

        fake.set('s1', 'configEntries', [
            { id: 'e1', name: 'Attic', domain: 'hue' },
        ]);
        await el.updateComplete;
        expect(box.helper).toBe('Attic');
        expect(box.value).toBe('e1');
        expect(changes).toEqual([]);

        el.remove();
        expect(fake.listenerCount('s1', 'configEntries')).toBe(0);
    });
});

describe('a statistic field with multiple', () => {
    it('keeps every stored id, in a box each, with its name', async () => {
        const fake = installFakeHaDataSource();
        const { el, changes } = await mount(
            { ids: { type: 'value', value: ['sensor.a', 'other:b'] } },
            [
                {
                    label: '',
                    fields: [
                        {
                            name: 'ids',
                            label: 'IDs',
                            required: true,
                            selector: { statistic: { multiple: true } },
                        },
                    ],
                },
            ],
        );
        el.serverId = 's1';
        fake.set('s1', 'entities', {
            'sensor.a': {
                entity_id: 'sensor.a',
                state: '1',
                attribute_names: ['state_class'],
                attributes: { friendly_name: 'Power' },
            },
        });
        await el.updateComplete;
        const list = el.shadowRoot!.querySelector('ha-ws-text-list')!;
        await list.updateComplete;
        const rows = list.shadowRoot!.querySelector('ha-ws-editable-list')!;
        await rows.updateComplete;
        const boxes = [
            ...rows.shadowRoot!.querySelectorAll('ha-ws-property-combobox'),
        ];
        expect(boxes.map(({ value, helper }) => [value, helper])).toEqual([
            ['sensor.a', 'Power'],
            ['other:b', ''],
        ]);
        expect(changes).toEqual([]);
    });
});
