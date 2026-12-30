// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { deviceFieldLabels } from '../../test-helpers/device-fields.js';
import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type {
    DeviceCapability,
    DeviceField,
    HaDeviceFields,
} from './HaDeviceFields.js';

beforeAll(() => {
    installRedTranslate();
    // the combobox's list watches its size, which jsdom can't
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
});
afterEach(() => {
    document.body.innerHTML = '';
});

async function settle(el: Element) {
    await (el as HaDeviceFields).updateComplete;
    for (const child of el.shadowRoot?.querySelectorAll('*') ?? []) {
        if (!('updateComplete' in child)) continue;
        await settle(child);
    }
}

async function mount(fields: DeviceField[], value: DeviceCapability[] = []) {
    await import('./HaDeviceFields.js');
    const el = document.createElement('ha-ws-device-fields');
    el.labels = deviceFieldLabels;
    el.fields = fields;
    el.value = value;
    const events: DeviceCapability[][] = [];
    el.addEventListener('change', (e) =>
        events.push((e as CustomEvent).detail?.value),
    );
    const leaked: Event[] = [];
    el.addEventListener('value-changed', (e) => leaked.push(e));
    document.body.append(el);
    await settle(el);
    return { el, events, leaked };
}

const row = (el: HaDeviceFields, name: string) =>
    el.shadowRoot!.querySelector<HTMLElement>(`[data-field="${name}"]`)!;

const all = <T extends Element>(el: HaDeviceFields, selector: string) => [
    ...el.shadowRoot!.querySelectorAll<T>(selector),
];

/** The input inside a lib row's shadow root. */
const inner = <T extends Element = HTMLInputElement>(
    el: HaDeviceFields,
    name: string,
) => row(el, name).shadowRoot!.querySelector<T & Element>('#control')!;

async function type(
    el: HaDeviceFields,
    input: HTMLInputElement | HTMLTextAreaElement,
    text: string,
) {
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await settle(el);
}

async function check(
    el: HaDeviceFields,
    input: HTMLInputElement,
    checked: boolean,
) {
    input.checked = checked;
    input.dispatchEvent(new Event('change'));
    await settle(el);
}

async function pick(el: HaDeviceFields, control: Element, value: string) {
    control.dispatchEvent(
        new CustomEvent('value-changed', {
            detail: { value },
            bubbles: true,
            composed: true,
        }),
    );
    await settle(el);
}

describe('ha-ws-device-fields', () => {
    describe('boolean', () => {
        it('takes the stored value, else the default', async () => {
            const { el, events } = await mount(
                [
                    { name: 'stored', type: 'boolean', default: true },
                    {
                        name: 'group_value_write',
                        selector: { boolean: {} },
                        default: true,
                    },
                    { name: 'bare', type: 'boolean' },
                ],
                [{ name: 'stored', type: 'boolean', value: false }],
            );

            expect(el.value).toEqual([
                { name: 'stored', type: 'boolean', value: false },
                { name: 'group_value_write', type: 'boolean', value: true },
                { name: 'bare', type: 'boolean', value: false },
            ]);
            expect(inner(el, 'group_value_write').checked).toBe(true);
            expect(events).toEqual([]);
        });

        it('reports a tick of the user', async () => {
            const { el, events, leaked } = await mount([
                { name: 'flag', type: 'boolean' },
            ]);

            await check(el, inner(el, 'flag'), true);

            const expected = [{ name: 'flag', type: 'boolean', value: true }];
            expect(el.value).toEqual(expected);
            expect(events).toEqual([expected]);
            expect(leaked).toEqual([]);
        });
    });

    describe('an unsupported field', () => {
        it.each([
            [{ name: 'area_id', selector: { area: {} } }, 'selector: area'],
            [{ name: 'odd', type: 'constant' }, 'constant'],
            [{ name: 'none' }, ''],
        ])('shows the error and is left out: %o', async (field, kind) => {
            const { el } = await mount(
                [field],
                [{ name: field.name, type: kind, value: 'x' }],
            );

            const alert = row(el, field.name);
            expect(alert.localName).toBe('ha-ws-alert');
            expect(alert.textContent).toContain(`Unknown field type: ${kind}`);
            expect(alert.textContent).not.toContain('undefined');
            const link = alert.querySelector('a')!;
            expect(link.textContent?.trim()).toBe('Report');
            expect(new URL(link.href).searchParams.get('title')).toBe(
                `[Device Node] Unknown extra type: ${kind}`,
            );
            expect(el.value).toEqual([]);
        });
    });

    it('renders names from Home Assistant as text', async () => {
        const name = '<img src=x>_"quoted"';
        const { el } = await mount([
            { name, type: 'boolean' },
            { name: 'b', selector: { '<img src=y>': {} } },
        ]);

        expect(all(el, 'img')).toEqual([]);
        const [checkbox] = all<HTMLElement & { label: string }>(
            el,
            'ha-ws-checkbox',
        );
        expect(checkbox.label).toBe('<img Src=x> "quoted"');
    });

    describe('number', () => {
        const level = {
            name: 'level',
            default: 20,
            selector: {
                number: {
                    min: 0,
                    max: 100,
                    step: 5,
                    unit_of_measurement: '%',
                },
            },
        };

        it('takes the stored value, else the default', async () => {
            const { el } = await mount(
                [
                    level,
                    { ...level, name: 'kept' },
                    { name: 'empty', type: 'number' },
                ],
                [{ name: 'kept', type: 'number', value: 500 }],
            );

            expect(el.value).toEqual([
                { name: 'level', type: 'number', value: 20 },
                { name: 'kept', type: 'number', value: 500 },
            ]);
            const input = inner(el, 'level');
            expect([input.min, input.max, input.step]).toEqual([
                '0',
                '100',
                '5',
            ]);
            expect(
                row(el, 'level').shadowRoot!.querySelector('.unit')!
                    .textContent,
            ).toBe('%');
        });

        it('leaves out a stored value that is not a number', async () => {
            const { el } = await mount(
                [level],
                [{ name: 'level', type: 'number', value: 'abc' }],
            );

            expect(el.value).toEqual([]);
        });

        it('follows what the user types', async () => {
            const { el, events, leaked } = await mount([level]);

            await type(el, inner(el, 'level'), '35');
            await type(el, inner(el, 'level'), '');

            expect(events).toEqual([
                [{ name: 'level', type: 'number', value: 35 }],
                [],
            ]);
            expect(leaked).toEqual([]);
        });
    });

    describe('float', () => {
        const above = {
            name: 'above',
            type: 'float',
            default: 3,
            description: { suffix: '°C' },
        };

        it('takes the stored value, else the default', async () => {
            const { el, events } = await mount(
                [above, { ...above, name: 'below' }],
                [{ name: 'above', type: 'float', value: 12.5 }],
            );

            expect(el.value).toEqual([
                { name: 'above', type: 'float', value: 12.5 },
                { name: 'below', type: 'float', value: 3 },
            ]);
            expect(inner(el, 'above').value).toBe('12.5');
            expect(inner(el, 'below').value).toBe('3');
            expect(events).toEqual([]);
            expect(
                row(el, 'above').shadowRoot!.querySelector('.suffix')!
                    .textContent,
            ).toContain('°C');
        });

        it('leaves out text that is not a number', async () => {
            const { el, events } = await mount([above]);

            await type(el, inner(el, 'above'), '1.5');
            await type(el, inner(el, 'above'), '1.5x');

            expect(events).toEqual([
                [{ name: 'above', type: 'float', value: 1.5 }],
                [],
            ]);
        });
    });

    it('leaves an optional float or period blank, despite its default', async () => {
        const { el, events } = await mount([
            { name: 'above', type: 'float', optional: true, default: 3 },
            {
                name: 'for',
                type: 'positive_time_period_dict',
                optional: true,
                default: { minutes: 5 },
            },
        ]);

        expect(el.value).toEqual([]);
        expect(inner(el, 'above').value).toBe('');
        expect(row(el, 'for').querySelector('input')!.value).toBe('');
        expect(events).toEqual([]);
    });

    describe('positive_time_period_dict', () => {
        const period = { name: 'for', type: 'positive_time_period_dict' };
        const amount = (el: HaDeviceFields) =>
            row(el, 'for').querySelector('input')!;
        const unit = (el: HaDeviceFields) =>
            row(el, 'for').querySelector('ha-ws-select')!;

        it('takes the stored amount and unit', async () => {
            const stored = { ...period, value: 5, unit: 'minutes' };
            const { el } = await mount([period], [stored]);

            expect(el.value).toEqual([stored]);
            expect(amount(el).value).toBe('5');
            expect(unit(el).value).toBe('minutes');
        });

        it.each([
            [{ minutes: 5 }, 5, 'minutes'],
            [{ hours: 1, minutes: 30, seconds: 0 }, 90, 'minutes'],
            [{ hours: 0, minutes: 0, seconds: 0 }, 0, 'seconds'],
        ])(
            'takes the default %o without a stored value',
            async (def, value, inUnit) => {
                const { el, events } = await mount([
                    { ...period, default: def },
                ]);

                expect(el.value).toEqual([{ ...period, value, unit: inUnit }]);
                expect(amount(el).value).toBe(String(value));
                expect(unit(el).value).toBe(inUnit);
                expect(events).toEqual([]);
            },
        );

        it('takes the stored value over the default', async () => {
            const stored = { ...period, value: 5, unit: 'seconds' };
            const { el } = await mount(
                [{ ...period, default: { minutes: 1 } }],
                [stored],
            );

            expect(el.value).toEqual([stored]);
        });

        it('is empty and in seconds without a stored value or a default', async () => {
            const { el, events } = await mount([period]);

            expect(el.value).toEqual([]);
            expect(unit(el).value).toBe('seconds');
            expect(unit(el).items).toEqual([
                { value: 'seconds', label: 'seconds' },
                { value: 'minutes', label: 'minutes' },
                { value: 'hours', label: 'hours' },
            ]);

            await pick(el, unit(el), 'hours');
            await type(el, amount(el), '2');

            expect(events.at(-1)).toEqual([
                { ...period, value: 2, unit: 'hours' },
            ]);
        });
    });

    describe('string and text', () => {
        const note = { name: 'note', type: 'string', default: 'hi' };
        const long = {
            name: 'long',
            selector: { text: { multiline: true, suffix: 'chars' } },
        };
        const short = { name: 'short', selector: { text: { suffix: 'ms' } } };

        it('takes the stored value, else the default', async () => {
            const { el } = await mount(
                [note, long, short, { ...note, name: 'cleared' }],
                [
                    { name: 'long', type: 'text', value: 'a\nb' },
                    { name: 'cleared', type: 'string', value: '' },
                ],
            );

            expect(el.value).toEqual([
                { name: 'note', type: 'string', value: 'hi' },
                { name: 'long', type: 'text', value: 'a\nb' },
            ]);
            expect(row(el, 'long').localName).toBe('ha-ws-textarea-field');
            expect(
                row(el, 'long').shadowRoot!.querySelector('.helper')!
                    .textContent,
            ).toBe('chars');
            expect(
                row(el, 'short').shadowRoot!.querySelector('.suffix')!
                    .textContent,
            ).toContain('ms');
        });

        it('follows what the user types', async () => {
            const { el, events } = await mount([long, short]);

            await type(el, inner(el, 'long'), 'x\ny');
            await type(el, inner(el, 'short'), 'z');

            expect(events.at(-1)).toEqual([
                { name: 'long', type: 'text', value: 'x\ny' },
                { name: 'short', type: 'text', value: 'z' },
            ]);
        });
    });

    describe('integer', () => {
        const brightness = {
            name: 'brightness',
            type: 'integer',
            optional: true,
            valueMin: 0,
            valueMax: 255,
        };
        const parts = (el: HaDeviceFields, name = 'brightness') => {
            const [include, range, text] = row(el, name).querySelectorAll(
                'input',
            );
            return { include, range, text };
        };

        it('is left out until included, starting at the middle', async () => {
            const { el, events } = await mount([brightness]);
            const { include, range, text } = parts(el);

            expect(el.value).toEqual([]);
            expect(include.checked).toBe(false);
            expect([range.value, text.value]).toEqual(['128', '128']);
            expect([range.disabled, text.disabled]).toEqual([true, true]);

            await check(el, include, true);

            expect([range.disabled, text.disabled]).toEqual([false, false]);
            expect(events).toEqual([
                [{ name: 'brightness', type: 'integer', value: 128 }],
            ]);
        });

        it('is included with a stored value', async () => {
            const stored = {
                name: 'brightness',
                type: 'integer',
                value: 7,
            };
            const { el } = await mount([brightness], [stored]);

            expect(parts(el).include.checked).toBe(true);
            expect(parts(el).range.value).toBe('7');
            expect(el.value).toEqual([stored]);
        });

        it('has no include box when it is not optional', async () => {
            const { el } = await mount([{ ...brightness, optional: false }]);

            expect(parts(el).include.hidden).toBe(true);
            expect(el.value).toEqual([
                { name: 'brightness', type: 'integer', value: 128 },
            ]);
        });

        it.each([999, -5, 2.5, '7'])(
            'keeps a stored %o, with the slider as near as it gets',
            async (value) => {
                const stored = { name: 'brightness', type: 'integer', value };
                const { el, events } = await mount([brightness], [stored]);

                expect(el.value).toEqual([stored]);
                expect(parts(el).text.value).toBe(String(value));
                expect(events).toEqual([]);
            },
        );

        it('takes the default without a stored value', async () => {
            const { el } = await mount([
                { ...brightness, optional: false, default: 200 },
                { ...brightness, name: 'optional', default: 30 },
            ]);

            expect(el.value).toEqual([
                { name: 'brightness', type: 'integer', value: 200 },
            ]);
            expect(parts(el).text.value).toBe('200');
            expect(parts(el, 'optional').range.value).toBe('30');
        });

        it.each([
            [undefined, undefined, 50],
            [1, 4, 3],
        ])(
            'starts in the middle of %o and %o as a range input does: %o',
            async (valueMin, valueMax, held) => {
                const { el } = await mount([
                    { ...brightness, optional: false, valueMin, valueMax },
                ]);

                expect(el.value).toMatchObject([{ value: held }]);
                expect(parts(el).range.value).toBe(String(held));
            },
        );

        it('keeps the slider and the box together', async () => {
            const { el } = await mount([{ ...brightness, optional: false }]);
            const { range, text } = parts(el);

            await type(el, range, '20');
            expect(text.value).toBe('20');

            await type(el, text, '999');
            text.dispatchEvent(new Event('change'));
            await settle(el);

            expect([range.value, text.value]).toEqual(['255', '255']);
            expect(el.value).toMatchObject([{ value: 255 }]);
        });

        it('lets the user type past the minimum, and clamps when done', async () => {
            const { el, events } = await mount([
                { ...brightness, optional: false, valueMin: 10 },
            ]);
            const { text } = parts(el);
            const key = async (typed: string) => {
                await type(el, text, typed);
                text.dispatchEvent(new Event('keyup'));
                await settle(el);
            };

            await key('1');
            expect(text.value).toBe('1');
            await key('15');
            expect(el.value).toMatchObject([{ value: 15 }]);
            expect(events).toHaveLength(1);

            await key('5');
            text.dispatchEvent(new Event('change'));
            await settle(el);
            expect(text.value).toBe('10');
            expect(el.value).toMatchObject([{ value: 10 }]);
        });

        it('goes back to the held value when the box is left without a number', async () => {
            const { el, events } = await mount([
                { ...brightness, optional: false },
            ]);
            const { text } = parts(el);

            await type(el, text, 'abc');
            text.dispatchEvent(new Event('change'));
            await settle(el);

            expect(text.value).toBe('128');
            expect(events).toEqual([]);
        });
    });

    describe('duration', () => {
        const hold = {
            name: 'hold',
            default: { minutes: 1 },
            selector: { duration: {} },
        };
        const boxes = (el: HaDeviceFields, name = 'hold') => [
            ...row(el, name).querySelectorAll('input'),
        ];

        it('takes the stored parts, else the default', async () => {
            const { el } = await mount(
                [
                    hold,
                    { ...hold, name: 'kept' },
                    { ...hold, default: undefined, name: 'empty' },
                ],
                [
                    {
                        name: 'kept',
                        type: 'duration',
                        value: { hours: 1, seconds: 30 },
                    },
                ],
            );

            expect(el.value).toEqual([
                { name: 'hold', type: 'duration', value: { minutes: 1 } },
                {
                    name: 'kept',
                    type: 'duration',
                    value: { hours: 1, seconds: 30 },
                },
            ]);
            expect(boxes(el, 'kept').map((b) => b.value)).toEqual([
                '1',
                '',
                '30',
            ]);
            expect(row(el, 'hold').textContent).toContain('minutes');
        });

        it('follows what the user types', async () => {
            const { el, events } = await mount([hold]);
            const [hours, minutes] = boxes(el);

            await type(el, minutes, '');
            await type(el, hours, '2');

            expect(events).toEqual([
                [],
                [{ name: 'hold', type: 'duration', value: { hours: 2 } }],
            ]);
        });
    });

    describe('select', () => {
        const options = [
            'fast',
            ['slow', 'Slow'],
            { value: 3, label: 'Three' },
        ];
        const mode = {
            name: 'mode',
            optional: true,
            selector: { select: { options } },
        };
        const select = (el: HaDeviceFields, name = 'mode') =>
            row(el, name).querySelector('ha-ws-select')!;

        it('offers the options, after a blank one', async () => {
            const { el } = await mount([mode]);

            expect(select(el).items).toEqual([
                { value: '', label: '' },
                { value: 'fast', label: 'fast' },
                { value: 'slow', label: 'Slow' },
                { value: '3', label: 'Three' },
            ]);
            expect(el.value).toEqual([]);
        });

        it.each([
            ['not optional', { ...mode, optional: false }],
            ['a legacy field', { name: 'mode', type: 'select', options }],
        ])('starts at the first option when %s', async (_, field) => {
            const { el } = await mount([field]);

            expect(el.value).toEqual([
                { name: 'mode', type: 'select', value: 'fast' },
            ]);
        });

        it('takes the default, and a stored value over it', async () => {
            const { el } = await mount(
                [
                    { ...mode, default: 'slow' },
                    { ...mode, name: 'kept', default: 'slow' },
                ],
                [{ name: 'kept', type: 'select', value: 'gone' }],
            );

            expect(el.value).toEqual([
                { name: 'mode', type: 'select', value: 'slow' },
                { name: 'kept', type: 'select', value: 'gone' },
            ]);
            expect(select(el, 'mode').items[0].value).toBe('fast');
            expect(select(el, 'kept').items.at(-1)).toEqual({
                value: 'gone',
                label: 'gone',
            });
        });

        it('follows the pick', async () => {
            const { el, events, leaked } = await mount([mode]);

            await pick(el, select(el), '3');

            expect(events).toEqual([
                [{ name: 'mode', type: 'select', value: '3' }],
            ]);
            expect(leaked).toEqual([]);
        });
    });

    describe('select with a custom value', () => {
        const field = {
            name: 'mode',
            optional: true,
            selector: {
                select: {
                    options: [{ value: 'a', label: 'Alpha' }],
                    custom_value: true,
                },
            },
        };
        const combobox = (el: HaDeviceFields) =>
            row(el, 'mode').querySelector('ha-ws-combobox')!;

        it('takes a stored value that is no option', async () => {
            const stored = { name: 'mode', type: 'select', value: 'own' };
            const { el } = await mount([field], [stored]);

            expect(combobox(el).value).toBe('own');
            expect(el.value).toEqual([stored]);
            expect(await combobox(el).search!('alp')).toEqual([
                { value: 'a', label: 'Alpha' },
            ]);
        });

        it('takes any text of the user', async () => {
            const { el, events } = await mount([field]);
            expect(el.value).toEqual([]);

            await pick(el, combobox(el), 'typed');

            expect(events).toEqual([
                [{ name: 'mode', type: 'select', value: 'typed' }],
            ]);
        });
    });

    describe('multiple select', () => {
        const field = (custom = false) => ({
            name: 'destination',
            optional: true,
            selector: {
                select: {
                    options: ['1/1/1', '1/1/2'],
                    multiple: true,
                    custom_value: custom,
                },
            },
        });
        const boxes = (el: HaDeviceFields) => [
            ...el
                .shadowRoot!.querySelector('ha-ws-checkbox-group')!
                .shadowRoot!.querySelectorAll('input'),
        ];
        const stored = (value: string[]) => ({
            name: 'destination',
            type: 'select',
            value,
        });

        it('is left out with nothing ticked', async () => {
            const { el } = await mount([field()]);

            expect(boxes(el).map((b) => b.checked)).toEqual([false, false]);
            expect(el.value).toEqual([]);
        });

        it('ticks the stored values, those that are no option too', async () => {
            const { el } = await mount([field()], [stored(['2/3/4', '1/1/2'])]);

            expect(boxes(el).map((b) => b.checked)).toEqual([
                false,
                true,
                true,
            ]);
            expect(el.value).toEqual([stored(['1/1/2', '2/3/4'])]);
        });

        it('takes the default', async () => {
            const { el } = await mount([{ ...field(), default: ['1/1/2'] }]);

            expect(el.value).toEqual([stored(['1/1/2'])]);
        });

        it('follows the ticks', async () => {
            const { el, events, leaked } = await mount([field()]);

            await check(el, boxes(el)[1], true);
            await check(el, boxes(el)[0], true);

            expect(events.at(-1)).toEqual([stored(['1/1/1', '1/1/2'])]);
            expect(leaked).toEqual([]);
        });

        it('adds a custom value with the button or Enter', async () => {
            const { el, events } = await mount([field(true)]);
            const input = () =>
                row(el, 'destination').querySelector<HTMLInputElement>(
                    'input[type="text"]',
                )!;

            input().value = ' 2/3/4 ';
            row(el, 'destination').querySelector('button')!.click();
            await settle(el);

            expect(input().value).toBe('');
            expect(el.value).toEqual([stored(['2/3/4'])]);

            input().value = '1/1/1';
            const enter = new KeyboardEvent('keydown', {
                key: 'Enter',
                cancelable: true,
            });
            input().dispatchEvent(enter);
            await settle(el);

            expect(enter.defaultPrevented).toBe(true);
            expect(el.value).toEqual([stored(['1/1/1', '2/3/4'])]);
            expect(boxes(el)).toHaveLength(3);
            expect(events).toHaveLength(2);
        });
    });

    describe('setting the value or the fields', () => {
        it('drops the edits and fires nothing', async () => {
            const { el, events } = await mount([
                { name: 'note', type: 'string' },
            ]);
            await type(el, inner(el, 'note'), 'typed');
            events.length = 0;

            el.value = [{ name: 'note', type: 'string', value: 'set' }];
            await settle(el);
            expect(inner(el, 'note').value).toBe('set');

            el.fields = [{ name: 'other', type: 'boolean' }];
            await settle(el);
            expect(el.value).toEqual([
                { name: 'other', type: 'boolean', value: false },
            ]);
            expect(events).toEqual([]);
        });

        it('keeps values set before the element was defined', async () => {
            const el = document.createElement(
                'ha-ws-device-fields-later' as 'ha-ws-device-fields',
            );
            el.fields = [{ name: 'note', type: 'string' }];
            el.value = [{ name: 'note', type: 'string', value: 'early' }];
            const { HaDeviceFields } = await import('./HaDeviceFields.js');
            customElements.define(
                'ha-ws-device-fields-later',
                class extends HaDeviceFields {},
            );
            document.body.append(el);
            await settle(el);

            expect(el.value).toEqual([
                { name: 'note', type: 'string', value: 'early' },
            ]);
            expect(inner(el, 'note').value).toBe('early');
        });
    });

    describe("a KNX telegram trigger's fields", () => {
        const flags = [
            'group_value_write',
            'group_value_response',
            'group_value_read',
            'incoming',
            'outgoing',
        ];
        const fields: DeviceField[] = [
            {
                name: 'destination',
                optional: true,
                selector: {
                    select: {
                        options: [
                            { value: '1/1/1', label: 'Living Room' },
                            { value: '1/1/2', label: 'Kitchen' },
                        ],
                        multiple: true,
                        custom_value: true,
                        mode: 'dropdown',
                    },
                },
            },
            ...flags.map((name) => ({
                name,
                optional: true,
                default: true,
                selector: { boolean: {} },
            })),
        ];

        it('has five ticked boxes and no error, and reads back what it got', async () => {
            const { el } = await mount(fields);

            expect(all(el, 'ha-ws-alert')).toEqual([]);
            expect(el.value).toEqual(
                flags.map((name) => ({ name, type: 'boolean', value: true })),
            );

            const stored = [
                {
                    name: 'destination',
                    type: 'select',
                    value: ['1/1/1', '2/3/4'],
                },
                ...flags.map((name) => ({
                    name,
                    type: 'boolean',
                    value: name !== 'incoming',
                })),
            ];
            el.value = stored;
            await settle(el);

            expect(el.value).toEqual(stored);
            expect(inner(el, 'incoming').checked).toBe(false);
        });
    });

    it('reads back the stored values of legacy type-based fields', async () => {
        const stored = [
            { name: 'flag', type: 'boolean', value: true },
            { name: 'above', type: 'float', value: 12.5 },
            { name: 'mode', type: 'select', value: 'b' },
            { name: 'note', type: 'string', value: 'ok' },
        ];
        const { el } = await mount(
            [
                { name: 'flag', type: 'boolean' },
                { name: 'above', type: 'float' },
                {
                    name: 'mode',
                    type: 'select',
                    options: [
                        ['a', 'A'],
                        ['b', 'B'],
                    ],
                },
                { name: 'note', type: 'string' },
            ],
            stored,
        );

        expect(el.value).toEqual(stored);
    });
});

describe('ha-ws-device-fields edge values', () => {
    it('holds an integer inside limits that leave no whole step', async () => {
        const { el } = await mount([
            {
                name: 'inverted',
                type: 'integer',
                valueMin: 10,
                valueMax: 5,
                optional: false,
            },
            {
                name: 'fraction',
                type: 'integer',
                valueMin: 0,
                valueMax: 2.5,
                default: 3,
                optional: false,
            },
        ]);

        expect(el.value.map((c) => c.value)).toEqual([10, 2]);
    });

    it('labels an option that has no label with its value', async () => {
        const { el } = await mount(
            [
                {
                    name: 'pair',
                    type: 'select',
                    options: [['a']] as unknown as DeviceField['options'],
                },
                {
                    name: 'object',
                    selector: { select: { options: [{ value: 'x' }] } },
                },
            ],
            [],
        );

        const items = (name: string) =>
            row(el, name).querySelector('ha-ws-select')!.items;
        expect(items('pair')).toEqual([{ value: 'a', label: 'a' }]);
        expect(items('object')).toEqual([{ value: 'x', label: 'x' }]);
    });

    it('leaves out a field with nothing to show', async () => {
        const { el } = await mount(
            [
                { name: 'choice', type: 'select' },
                { name: 'amount', type: 'float' },
                { name: 'blank', type: 'float', default: 1 },
            ],
            [{ name: 'blank', type: 'float' }],
        );

        expect(el.value).toEqual([]);
    });

    it('adds only a new, non-empty custom value on Enter', async () => {
        const { el, events } = await mount([
            {
                name: 'many',
                selector: {
                    select: {
                        options: ['a'],
                        multiple: true,
                        custom_value: true,
                    },
                },
            },
        ]);
        const input =
            el.shadowRoot!.querySelector<HTMLInputElement>('.add input')!;
        const press = async (text: string, key = 'Enter') => {
            input.value = text;
            input.dispatchEvent(new KeyboardEvent('keydown', { key }));
            await settle(el);
        };

        await press('b', 'x');
        await press('  ');
        expect(events).toEqual([]);
        await press('b');
        await press('b');

        expect(events).toHaveLength(1);
        expect(el.value[0].value).toEqual(['b']);
    });

    it('takes anything but a list as none, and needs no labels', async () => {
        await import('./HaDeviceFields.js');
        const el = document.createElement('ha-ws-device-fields');
        document.body.append(el);
        el.fields = undefined as unknown as DeviceField[];
        el.value = undefined as unknown as DeviceCapability[];
        await settle(el);
        expect(el.fields).toEqual([]);
        expect(el.value).toEqual([]);

        el.fields = [{ name: 'odd', type: 'nope' } as unknown as DeviceField];
        await settle(el);
        expect(el.shadowRoot!.querySelector('ha-ws-alert')).not.toBeNull();
    });

    describe('typed', () => {
        const fields = [
            { name: 'level', selector: { number: {} }, default: 20 },
            { name: 'ratio', type: 'float' },
            { name: 'count', type: 'integer', optional: false },
            { name: 'note', selector: { text: {} } },
            { name: 'title', type: 'string' },
        ];
        const source = (el: HaDeviceFields, name: string) =>
            row(el, name).querySelector('ha-ws-select.source');
        const dynamic = (el: HaDeviceFields, name: string) =>
            row(el, name).querySelector('ha-ws-typed-input')!;

        async function mountTyped(value: DeviceCapability[] = []) {
            const mounted = await mount([], []);
            mounted.el.typed = true;
            mounted.el.value = value;
            mounted.el.fields = fields;
            await settle(mounted.el);
            return mounted;
        }

        async function enter(
            el: HaDeviceFields,
            name: string,
            type: string,
            value: string,
        ) {
            dynamic(el, name).dispatchEvent(
                new CustomEvent('value-changed', {
                    detail: { type, value },
                    bubbles: true,
                    composed: true,
                }),
            );
            await settle(el);
        }

        it('offers other sources for number and text fields', async () => {
            const { el, events } = await mountTyped();

            for (const name of ['level', 'ratio', 'count', 'note', 'title']) {
                expect(source(el, name)).not.toBeNull();
            }
            expect(el.value.map((c) => c.valueType)).toEqual(
                el.value.map(() => 'value'),
            );
            expect(el.value[0]).toEqual({
                name: 'level',
                type: 'number',
                value: 20,
                valueType: 'value',
            });
            expect(events).toEqual([]);
        });

        it('offers none without `typed`', async () => {
            const { el } = await mount(fields);

            expect(all(el, '.source')).toEqual([]);
            expect(el.value.some((c) => 'valueType' in c)).toBe(false);
        });

        it('keeps a stored source and what it reads', async () => {
            const stored = [
                ['level', 'number', 'msg', 'payload.level'],
                ['ratio', 'float', 'flow', 'ratio'],
                ['count', 'integer', 'env', 'COUNT'],
                ['note', 'text', 'global', 'note'],
                ['title', 'string', 'jsonata', 'payload & "!"'],
            ].map(([name, type, valueType, value]) => ({
                name,
                type,
                value,
                valueType,
            }));
            const { el, events } = await mountTyped(stored);

            expect(el.value.slice(0, 5)).toEqual(stored);
            expect(dynamic(el, 'level').type).toBe('msg');
            expect(dynamic(el, 'level').value).toBe('payload.level');
            expect(events).toEqual([]);
        });

        it('switches to a source and back to the fixed value', async () => {
            const { el, events, leaked } = await mountTyped([
                { name: 'level', type: 'number', value: 5, valueType: 'value' },
            ]);

            await pick(el, source(el, 'level')!, 'msg');
            await enter(el, 'level', 'msg', 'level');

            expect(el.value[0]).toEqual({
                name: 'level',
                type: 'number',
                value: 'level',
                valueType: 'msg',
            });
            expect(events.at(-1)).toEqual(el.value);

            await enter(el, 'level', 'value', '');

            expect(el.value[0]).toEqual({
                name: 'level',
                type: 'number',
                value: 5,
                valueType: 'value',
            });
            expect(leaked).toEqual([]);
        });

        it('includes an optional integer that takes a source', async () => {
            const { el } = await mount([]);
            el.typed = true;
            el.fields = [{ name: 'count', type: 'integer' }];
            await settle(el);
            expect(el.value).toEqual([]);

            await pick(el, source(el, 'count')!, 'flow');
            await enter(el, 'count', 'flow', 'n');

            expect(el.value).toEqual([
                {
                    name: 'count',
                    type: 'integer',
                    value: 'n',
                    valueType: 'flow',
                },
            ]);
        });

        const options = ['a', 'b'];
        it.each([
            [{ name: 'f', type: 'boolean', default: true }, true],
            [{ name: 'f', selector: { boolean: {} } }, false],
            [{ name: 'f', type: 'select', options }, 'a'],
            [{ name: 'f', selector: { select: { options } } }, 'a'],
            [
                {
                    name: 'f',
                    selector: { select: { options, custom_value: true } },
                    default: 'b',
                },
                'b',
            ],
            [
                {
                    name: 'f',
                    selector: { select: { options, multiple: true } },
                    default: ['b'],
                },
                ['b'],
            ],
            [
                {
                    name: 'f',
                    selector: {
                        select: {
                            options,
                            multiple: true,
                            custom_value: true,
                        },
                    },
                    default: ['c'],
                },
                ['c'],
            ],
            [
                {
                    name: 'f',
                    selector: { duration: {} },
                    default: { minutes: 2 },
                },
                { minutes: 2 },
            ],
            [
                {
                    name: 'f',
                    type: 'positive_time_period_dict',
                    default: { minutes: 2 },
                },
                2,
            ],
        ])(
            'switches %o to a source and back',
            async (field: DeviceField, fixed) => {
                const { el, events, leaked } = await mount([]);
                el.typed = true;
                el.fields = [field];
                await settle(el);
                const before = el.value;
                expect(before).toMatchObject([
                    { value: fixed, valueType: 'value' },
                ]);

                await pick(el, source(el, 'f')!, 'msg');
                await enter(el, 'f', 'msg', 'payload');

                expect(el.value).toEqual([
                    {
                        name: 'f',
                        type: before[0].type,
                        value: 'payload',
                        valueType: 'msg',
                    },
                ]);
                expect(events.at(-1)).toEqual(el.value);

                await enter(el, 'f', 'value', '');

                expect(el.value).toEqual(before);
                expect(leaked).toEqual([]);
            },
        );

        it('focuses the plain input of a fixed value picked again', async () => {
            const { el } = await mountTyped([
                {
                    name: 'count',
                    type: 'integer',
                    value: 'n',
                    valueType: 'msg',
                },
            ]);

            await enter(el, 'count', 'value', '');

            await expect
                .poll(() => el.shadowRoot!.activeElement?.getAttribute('type'))
                .toBe('range');
        });

        it('offers a source beside a text area', async () => {
            const { el } = await mount([]);
            el.typed = true;
            el.fields = [
                { name: 'f', selector: { text: { multiline: true } } },
            ];
            await settle(el);

            expect(el.typed).toBe(true);
            expect(source(el, 'f')).not.toBeNull();
            expect(row(el, 'f').querySelector('ha-ws-textarea-field')).not.toBe(
                null,
            );
        });

        it('reads a stored source without a value as empty', async () => {
            const { el } = await mountTyped([
                { name: 'level', type: 'number', valueType: 'msg' } as any,
            ]);

            expect(el.value[0]).toMatchObject({ value: '', valueType: 'msg' });
        });
    });
});
