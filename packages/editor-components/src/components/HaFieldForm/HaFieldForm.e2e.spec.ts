import './HaFieldForm.js';

import jsonata from 'jsonata';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { FieldKind } from '../../utils/field-kind.js';
import { FIELD_KIND_SAMPLES } from '../../utils/field-kind-samples.js';
import type { FieldDef, FieldValue } from '../../utils/field-schema.js';
import type { HaFieldForm } from './HaFieldForm.js';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(
    field: Partial<FieldDef> & { selector: FieldDef['selector'] },
    value: FieldValue = {},
    entityIds: string[] = [],
) {
    const el = document.createElement('ha-ws-field-form') as HaFieldForm;
    const changes: FieldValue[] = [];
    el.addEventListener('change', (e) =>
        changes.push((e as CustomEvent).detail.value),
    );
    el.schema = [
        {
            label: '',
            fields: [{ name: 'f', label: 'F', required: true, ...field }],
        },
    ];
    el.value = value;
    el.serverId = 'srv';
    el.entityIds = entityIds;
    document.body.append(el);
    await el.updateComplete;
    const widget = (tag: string) =>
        el.shadowRoot!.querySelector<HTMLElement>(tag)!;
    const input = (tag: string, selector = 'input#control') =>
        widget(tag).shadowRoot!.querySelector<HTMLInputElement>(selector)!;
    const type = async (target: HTMLInputElement, text: string) => {
        target.value = text;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
    };
    return { el, changes, widget, input, type };
}

const last = (changes: FieldValue[]) => changes.at(-1)?.f;

describe('date, time and datetime', () => {
    it('stores Home Assistant text', async () => {
        const date = await mount({ selector: { date: null } });
        await date.type(date.input('ha-ws-datetime-field'), '2026-03-04');
        expect(last(date.changes)).toEqual({
            type: 'value',
            value: '2026-03-04',
        });
        document.body.innerHTML = '';

        const time = await mount({ selector: { time: null } });
        await time.type(time.input('ha-ws-datetime-field'), '10:30');
        expect(last(time.changes)?.value).toBe('10:30:00');
        document.body.innerHTML = '';

        const dt = await mount({ selector: { datetime: null } });
        await dt.type(dt.input('ha-ws-datetime-field'), '2026-03-04T10:30');
        expect(last(dt.changes)?.value).toBe('2026-03-04 10:30:00');
    });

    it('keeps a value it cannot show', async () => {
        const { changes, input } = await mount(
            { selector: { datetime: null } },
            { f: { type: 'value', value: '{{ now() }}' } },
        );
        expect(input('ha-ws-datetime-field').value).toBe('');
        expect(changes).toEqual([]);
    });
});

const unitSelect = (widget: (tag: string) => HTMLElement) =>
    widget('ha-ws-duration-field').shadowRoot!.querySelector('ha-ws-select')!;

const unitOptions = (widget: (tag: string) => HTMLElement) =>
    (unitSelect(widget) as unknown as { items: { value: string }[] }).items.map(
        (i) => i.value,
    );

const chooseUnit = (select: Element, value: string) =>
    select.dispatchEvent(
        new CustomEvent('value-changed', {
            detail: { value },
            bubbles: true,
            composed: true,
        }),
    );

describe('duration', () => {
    it('is an amount box and a unit select, and stores one unit', async () => {
        const { widget, input, type, changes } = await mount({
            selector: { duration: {} },
        });
        expect(unitOptions(widget)).toEqual(['hours', 'minutes', 'seconds']);
        expect(unitSelect(widget).value).toBe('seconds');
        await type(input('ha-ws-duration-field'), '90');
        expect(last(changes)).toEqual({
            type: 'value',
            value: { seconds: 90 },
        });
    });

    it('carries the amount to a newly chosen unit', async () => {
        const { widget, changes } = await mount(
            { selector: { duration: {} } },
            { f: { type: 'value', value: { minutes: 5 } } },
        );
        expect(unitSelect(widget).value).toBe('minutes');
        chooseUnit(unitSelect(widget), 'hours');
        expect(last(changes)?.value).toEqual({ hours: 5 });
    });

    it('offers days and milliseconds only when allowed', async () => {
        const { widget } = await mount({
            selector: {
                duration: { enable_day: true, enable_millisecond: true },
            },
        });
        expect(unitOptions(widget)).toEqual([
            'days',
            'hours',
            'minutes',
            'seconds',
            'milliseconds',
        ]);
    });

    it('sends nothing for an empty box', async () => {
        const { input, type, changes } = await mount({
            selector: { duration: {} },
        });
        await type(input('ha-ws-duration-field'), '');
        expect(changes).toEqual([]);
    });

    it('keeps a value with several units and shows it as the placeholder', async () => {
        const { widget, input, changes } = await mount(
            { selector: { duration: {} } },
            {
                f: {
                    type: 'value',
                    value: { hours: 1, minutes: 5, seconds: 30 },
                },
            },
        );
        expect(input('ha-ws-duration-field').value).toBe('');
        expect(input('ha-ws-duration-field').placeholder).toBe('1h 5m 30s');
        // no unit to show for it, so the select waits for an amount
        expect(unitSelect(widget).disabled).toBe(true);
        expect(changes).toEqual([]);
    });
});

describe('duration extras', () => {
    it('takes whole milliseconds', async () => {
        const { widget, input, type, changes } = await mount({
            selector: { duration: { enable_millisecond: true } },
        });
        chooseUnit(unitSelect(widget), 'milliseconds');
        await (
            widget('ha-ws-duration-field') as {
                updateComplete: Promise<unknown>;
            }
        ).updateComplete;
        await type(input('ha-ws-duration-field'), '250');
        expect(input('ha-ws-duration-field').step).toBe('1');
        expect(last(changes)?.value).toEqual({ milliseconds: 250 });
    });

    it('rejects fractions of a millisecond', async () => {
        const { widget, input, type, changes } = await mount({
            selector: { duration: { enable_millisecond: true } },
        });
        chooseUnit(unitSelect(widget), 'milliseconds');
        await (
            widget('ha-ws-duration-field') as {
                updateComplete: Promise<unknown>;
            }
        ).updateComplete;
        await type(input('ha-ws-duration-field'), '1.5');
        expect(changes).toEqual([]);
    });

    it('takes a negative amount only when allowed', async () => {
        const off = await mount({ selector: { duration: {} } });
        expect(off.input('ha-ws-duration-field').min).toBe('0');
        await off.type(off.input('ha-ws-duration-field'), '-5');
        expect(off.changes).toEqual([]);
        document.body.innerHTML = '';

        const on = await mount({
            selector: { duration: { allow_negative: true } },
        });
        expect(on.input('ha-ws-duration-field').min).toBe('');
        await on.type(on.input('ha-ws-duration-field'), '-5');
        expect(last(on.changes)?.value).toEqual({ seconds: -5 });
    });

    it('shows a stored negative duration', async () => {
        const { input } = await mount(
            { selector: { duration: { allow_negative: true } } },
            { f: { type: 'value', value: { minutes: -5 } } },
        );
        expect(input('ha-ws-duration-field').value).toBe('-5');
    });
});

describe('text type, prefix and suffix', () => {
    it('sets the input type, so a password is masked', async () => {
        const { input } = await mount({
            selector: { text: { type: 'password' } },
        });
        expect(input('ha-ws-text-field').type).toBe('password');
    });

    it('is a plain text input without a type', async () => {
        const { input } = await mount({ selector: { text: {} } });
        expect(input('ha-ws-text-field').type).toBe('text');
    });

    it('shows the prefix and suffix inside the box', async () => {
        const { widget, input } = await mount({
            selector: { text: { prefix: 'https://', suffix: '.local' } },
        });
        const root = widget('ha-ws-text-field').shadowRoot!;
        const box = input('ha-ws-text-field').getBoundingClientRect();
        const prefix = root.querySelector('.prefix')!;
        const suffix = root.querySelector('.suffix')!;
        expect(prefix.textContent).toBe('https://');
        expect(suffix.textContent).toBe('.local');
        const p = prefix.getBoundingClientRect();
        const s = suffix.getBoundingClientRect();
        expect(p.left).toBeGreaterThanOrEqual(box.left);
        expect(s.right).toBeLessThanOrEqual(box.right);
        expect(p.right).toBeLessThanOrEqual(s.left);
    });

    it('does not put the prefix in the value', async () => {
        const { input, type, changes } = await mount({
            selector: { text: { prefix: '$' } },
        });
        await type(input('ha-ws-text-field'), '5');
        expect(last(changes)?.value).toBe('5');
    });
});

describe('text multiple', () => {
    const list = (widget: (tag: string) => HTMLElement) =>
        widget('ha-ws-text-list').shadowRoot!.querySelector(
            'ha-ws-editable-list',
        ) as HTMLElement;
    const boxes = (widget: (tag: string) => HTMLElement) =>
        [...list(widget).shadowRoot!.querySelectorAll('ha-ws-text-field')].map(
            (f) => f.shadowRoot!.querySelector('input')!,
        );

    it('adds, edits and removes strings and stores an array', async () => {
        const { el, widget, changes } = await mount({
            selector: { text: { multiple: true } },
        });
        expect(widget('ha-ws-text-list')).toBeTruthy();
        const add = () =>
            list(widget).shadowRoot!.querySelector<HTMLButtonElement>('.add')!;
        add().click();
        await el.updateComplete;
        await new Promise((resolve) => setTimeout(resolve, 50));
        const first = boxes(widget)[0];
        first.value = 'a';
        first.dispatchEvent(new Event('input', { bubbles: true }));
        add().click();
        await new Promise((resolve) => setTimeout(resolve, 50));
        const second = boxes(widget)[1];
        second.value = 'b';
        second.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(last(changes)).toEqual({ type: 'value', value: ['a', 'b'] });

        list(widget)
            .shadowRoot!.querySelector<HTMLButtonElement>('.remove')!
            .click();
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(last(changes)?.value).toEqual(['b']);
    });

    it('shows a stored array and changes nothing', async () => {
        const { widget, changes, el } = await mount(
            { selector: { text: { multiple: true } } },
            { f: { type: 'value', value: ['x', 'y'] } },
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(boxes(widget).map((b) => b.value)).toEqual(['x', 'y']);
        expect(changes).toEqual([]);
        expect(el.value.f.value).toEqual(['x', 'y']);
    });

    it('applies type and affixes to each box', async () => {
        const { widget } = await mount(
            {
                selector: {
                    text: { multiple: true, type: 'password', suffix: 'kg' },
                },
            },
            { f: { type: 'value', value: ['x'] } },
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(boxes(widget)[0].type).toBe('password');
        const field =
            list(widget).shadowRoot!.querySelector('ha-ws-text-field')!;
        expect(field.shadowRoot!.querySelector('.suffix')?.textContent).toBe(
            'kg',
        );
    });

    it('keeps a JSONata entry for a field already set to a source', async () => {
        const { widget } = await mount(
            { selector: { text: { multiple: true } } },
            { f: { type: 'jsonata', value: '$x' } },
        );
        expect(widget('ha-ws-text-list')).toBeNull();
    });
});

describe('media multiple', () => {
    const value = [
        { media_content_id: 'a', media_content_type: 'image/png' },
        { media_content_id: 'b', media_content_type: 'image/png' },
    ];

    it('edits one row and keeps focus in its box', async () => {
        const { el, widget, changes } = await mount(
            { selector: { media: { multiple: true } } },
            { f: { type: 'value', value } },
        );
        const list = () =>
            widget('ha-ws-media-list').shadowRoot!.querySelector(
                'ha-ws-editable-list',
            )!;
        const row = () =>
            list().shadowRoot!.querySelectorAll('ha-ws-media-field')[1];
        await expect.poll(() => row()?.shadowRoot).toBeTruthy();
        const box = () =>
            row().shadowRoot!.querySelector<HTMLInputElement>('input#control')!;
        await expect.poll(box).toBeTruthy();
        const typed = box();
        typed.focus();
        typed.value = 'c';
        typed.dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(last(changes)?.value).toEqual([
            value[0],
            { ...value[1], media_content_id: 'c' },
        ]);
        // the same row, not one rebuilt under the user
        expect(box()).toBe(typed);
        expect(row().shadowRoot!.activeElement).toBe(typed);
    });

    it('adds, fills and removes a row with the keyboard', async () => {
        const { widget, changes } = await mount(
            { selector: { media: { multiple: true } } },
            { f: { type: 'value', value: [value[0]] } },
        );
        const list = () =>
            widget('ha-ws-media-list').shadowRoot!.querySelector(
                'ha-ws-editable-list',
            )!.shadowRoot!;
        const boxes = () =>
            [...list().querySelectorAll('ha-ws-media-field')].flatMap((row) => [
                ...row.shadowRoot!.querySelectorAll('input'),
            ]);
        const focused = (box: number) => () =>
            boxes()[box]?.matches(':focus') ?? false;
        await expect.poll(() => boxes().length).toBe(2);

        boxes()[1].focus();
        // past the remove button to the add button
        await userEvent.keyboard('{Tab}{Tab}{Enter}');
        await expect.poll(() => boxes().length).toBe(4);
        // back over the new row's remove button to its content type
        await userEvent.keyboard('{Shift>}{Tab}{Tab}{/Shift}');
        await expect.poll(focused(3)).toBe(true);
        await userEvent.keyboard('text/plain');
        await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
        await expect.poll(focused(2)).toBe(true);
        await userEvent.keyboard('b');
        await expect
            .poll(() => last(changes)?.value)
            .toEqual([
                value[0],
                { media_content_id: 'b', media_content_type: 'text/plain' },
            ]);

        // on to the new row's remove button
        await userEvent.keyboard('{Tab}{Tab}{Enter}');
        await expect.poll(() => last(changes)?.value).toEqual([value[0]]);
    });
});

describe('colour and colour temperature', () => {
    it('stores [r, g, b] from the picker and the text box', async () => {
        const { widget, input, type, changes } = await mount({
            selector: { color_rgb: null },
        });
        await type(input('ha-ws-color-field'), '10, 20, 30');
        expect(last(changes)?.value).toEqual([10, 20, 30]);
        const picker =
            widget(
                'ha-ws-color-field',
            ).shadowRoot!.querySelector<HTMLInputElement>('input[type=color]')!;
        picker.value = '#ff0000';
        picker.dispatchEvent(new Event('input', { bubbles: true }));
        expect(last(changes)?.value).toEqual([255, 0, 0]);
    });

    it.each([
        ['mired', {}],
        ['mired', { unit: 'mired' }],
        ['K', { unit: 'kelvin' }],
    ])('labels a colour temperature box %s for %o', async (unit, config) => {
        const { widget } = await mount({ selector: { color_temp: config } });
        const box = widget('ha-ws-number-field').shadowRoot!;
        expect(box.querySelector('.unit')!.textContent).toBe(unit);
    });

    it('stores a number for colour temperature, with unit and range', async () => {
        const { widget, input, type, changes } = await mount({
            selector: { color_temp: { min: 2000, max: 6500 } },
        });
        await type(input('ha-ws-number-field'), '3000');
        expect(last(changes)?.value).toBe(3000);
        expect(input('ha-ws-number-field').placeholder).toBe('2000 – 6500');
        expect(widget('ha-ws-number-field').getAttribute('type')).toBeNull();
        expect(
            widget('ha-ws-number-field').shadowRoot!.querySelector(
                'input[type=range]',
            ),
        ).toBeNull();
    });
});

describe('number', () => {
    it('is never a slider and shows unit and range', async () => {
        const { el, input, widget } = await mount({
            selector: {
                number: {
                    min: 0,
                    max: 100,
                    mode: 'slider',
                    unit_of_measurement: '%',
                },
            },
        });
        expect(el.shadowRoot!.querySelector('input[type=range]')).toBeNull();
        expect(input('ha-ws-number-field').placeholder).toBe('0 – 100');
        const field = widget('ha-ws-number-field') as HTMLElement;
        const unit = field.shadowRoot!.querySelector('.unit') as HTMLElement;
        expect(unit.textContent).toBe('%');
        expect(el.shadowRoot!.querySelector('.unit')).toBeNull();
        // inside the input box, right-aligned, clear of the native spinner
        const box = input('ha-ws-number-field').getBoundingClientRect();
        const text = unit.getBoundingClientRect();
        expect(text.right).toBeLessThanOrEqual(box.right);
        expect(text.left).toBeGreaterThan(box.left);
        expect(text.top).toBeGreaterThanOrEqual(box.top);
        expect(text.bottom).toBeLessThanOrEqual(box.bottom);
        input('ha-ws-number-field').focus();
        const pad = parseFloat(
            getComputedStyle(input('ha-ws-number-field')).paddingRight,
        );
        expect(box.right - text.right).toBeLessThan(pad);
        expect(text.left).toBeGreaterThanOrEqual(box.left + 6);
    });
});

describe('constant', () => {
    it('shows its value and starts with it when ticked', async () => {
        const { el, changes } = await mount({
            required: false,
            selector: { constant: { value: true, label: 'Yes' } },
        });
        const box =
            el.shadowRoot!.querySelector<HTMLInputElement>('#include-f')!;
        box.checked = true;
        box.dispatchEvent(new Event('change'));
        expect(last(changes)).toEqual({ type: 'value', value: true });
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector('.constant')?.textContent).toBe(
            'Yes',
        );
    });
});

describe('checkbox group', () => {
    it('stores the ticked options as an array in option order', async () => {
        const { widget, el, changes } = await mount(
            {
                selector: {
                    select: { multiple: true, options: ['a', 'b', 'c'] },
                },
            },
            { f: { type: 'value', value: ['c'] } },
        );
        const boxes = widget(
            'ha-ws-checkbox-group',
        ).shadowRoot!.querySelectorAll<HTMLInputElement>('input');
        expect([...boxes].map((b) => b.checked)).toEqual([false, false, true]);
        boxes[0].checked = true;
        boxes[0].dispatchEvent(new Event('change'));
        await el.updateComplete;
        expect(last(changes)?.value).toEqual(['a', 'c']);
    });

    it('keeps a stored value that is not an option', async () => {
        const { widget, changes } = await mount(
            { selector: { select: { multiple: true, options: ['a', 'b'] } } },
            { f: { type: 'value', value: ['gone'] } },
        );
        const box = widget(
            'ha-ws-checkbox-group',
        ).shadowRoot!.querySelector<HTMLInputElement>('input')!;
        box.checked = true;
        box.dispatchEvent(new Event('change'));
        expect(last(changes)?.value).toEqual(['a', 'gone']);
    });
});

describe('area, device, floor and label pickers', () => {
    it('use the registry selectors, single or multiple', async () => {
        for (const [kind, multiple] of [
            ['area', false],
            ['device', true],
            ['floor', false],
            ['label', true],
        ] as const) {
            const { widget } = await mount({
                selector: { [kind]: multiple ? { multiple: true } : {} },
            });
            const picker = widget(`ha-ws-${kind}-selector`) as HTMLElement & {
                multiple: boolean;
                value: unknown;
            };
            expect(picker.multiple).toBe(multiple);
            expect(picker.value).toEqual(multiple ? [] : '');
            document.body.innerHTML = '';
        }
    });

    it('store the picked id in the real type', async () => {
        const { widget, changes } = await mount({
            selector: { area: { multiple: true } },
        });
        widget('ha-ws-area-selector').dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: ['kitchen'] },
                bubbles: true,
            }),
        );
        expect(last(changes)?.value).toEqual(['kitchen']);
    });
});

describe('suggestions', () => {
    it('offer the states of the targeted entities', async () => {
        const fake = installFakeHaDataSource();
        fake.set('srv', 'entities', {
            'light.a': {
                entity_id: 'light.a',
                state: 'on',
                attributes: { effect_list: ['rainbow'] },
            },
        });
        const { widget } = await mount({ selector: { state: {} } }, {}, [
            'light.a',
        ]);
        expect(
            (
                widget('ha-ws-property-combobox') as HTMLElement & {
                    items: { value: string }[];
                }
            ).items.map(({ value }) => value),
        ).toEqual(['on']);
        document.body.innerHTML = '';
        const attr = await mount(
            { selector: { state: { attribute: 'effect' } } },
            {},
            ['light.a'],
        );
        expect(
            (
                attr.widget('ha-ws-property-combobox') as HTMLElement & {
                    items: { value: string }[];
                }
            ).items.map(({ value }) => value),
        ).toEqual(['rainbow']);
    });

    it('store any typed id as text', async () => {
        const { widget, changes } = await mount({ selector: { theme: {} } });
        widget('ha-ws-property-combobox').dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'midnight' },
                bubbles: true,
            }),
        );
        expect(last(changes)).toEqual({ type: 'value', value: 'midnight' });
    });
});

describe('template', () => {
    it('is stored exactly as written', async () => {
        const { widget, el, changes } = await mount({
            selector: { template: null },
        });
        const area = widget(
            'ha-ws-textarea-field',
        ).shadowRoot!.querySelector<HTMLTextAreaElement>('textarea')!;
        const text = '{{ states("x") }}\n  {% if a %}b{% endif %} ';
        area.value = text;
        area.dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(last(changes)).toEqual({ type: 'value', value: text });
    });
});

describe('structured selectors', () => {
    const input = (widget: (tag: string) => HTMLElement) =>
        widget('ha-ws-structured-field')
            .shadowRoot!.querySelector('ha-ws-typed-input')!
            .shadowRoot!.querySelector<HTMLInputElement>('input')!;

    it('start on the JSON widget with an empty object', async () => {
        for (const kind of ['object', 'target', 'location', 'file']) {
            const { el, changes, widget } = await mount({
                required: false,
                selector: { [kind]: {} },
            });
            const box =
                el.shadowRoot!.querySelector<HTMLInputElement>('#include-f')!;
            box.checked = true;
            box.dispatchEvent(new Event('change'));
            await el.updateComplete;
            expect(last(changes)).toEqual({ type: 'value', value: {} });
            expect(widget('ha-ws-structured-field')).toBeTruthy();
            document.body.innerHTML = '';
        }
    });

    it('edits a media selector as a content ID and type', async () => {
        const { el, changes, widget } = await mount(
            { required: true, selector: { media: {} } },
            { f: { type: 'value', value: { media_content_type: 'music' } } },
        );
        const media = widget('ha-ws-media-field');
        const id =
            media.shadowRoot!.querySelector<HTMLInputElement>('input#control')!;
        id.value = 'media-source://a.mp3';
        id.dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(last(changes)).toEqual({
            type: 'value',
            value: {
                media_content_type: 'music',
                media_content_id: 'media-source://a.mp3',
            },
        });
    });

    it('stores parsed JSON, and shows a stored object unchanged', async () => {
        const { widget, el, changes } = await mount(
            { selector: { object: {} } },
            { f: { type: 'value', value: { a: [1], b: 'x' } } },
        );
        expect(input(widget).value).toBe('{"a":[1],"b":"x"}');
        expect(changes).toEqual([]);
        input(widget).value = '{"c": true}';
        input(widget).dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(last(changes)).toEqual({ type: 'value', value: { c: true } });
    });

    it('keeps invalid text as typed and reports it', async () => {
        const { widget, el, changes } = await mount({
            selector: { location: {} },
        });
        const problems: unknown[] = [];
        el.addEventListener('validity-change', (e) =>
            problems.push((e as CustomEvent).detail.problems),
        );
        input(widget).value = '{"latitude": ';
        input(widget).dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(last(changes)).toEqual({
            type: 'value',
            value: '{"latitude": ',
        });
        expect(input(widget).value).toBe('{"latitude": ');
        expect(el.shadowRoot!.querySelector('.problem.value')).toBeTruthy();
        expect(problems.at(-1)).toMatchObject([{ name: 'f', kind: 'value' }]);
    });

    it('leaves a stored JSONata expression as it is', async () => {
        const { el, changes, widget } = await mount(
            { selector: { target: {} } },
            { f: { type: 'jsonata', value: '{"entity_id": "light.a"}' } },
        );
        expect(changes).toEqual([]);
        expect(
            el.shadowRoot!.querySelector('ha-ws-structured-field'),
        ).toBeNull();
        expect(widget('ha-ws-typed-input')).toBeTruthy();
    });
});

describe('no fixed value', () => {
    it('starts unknown selectors on JSONata', async () => {
        const { el, changes } = await mount({
            required: false,
            selector: { something_new: {} },
        });
        const box =
            el.shadowRoot!.querySelector<HTMLInputElement>('#include-f')!;
        box.checked = true;
        box.dispatchEvent(new Event('change'));
        expect(last(changes)).toEqual({ type: 'jsonata', value: '' });
    });

    it('shows the field with a raw input holding its value', async () => {
        const { el, changes } = await mount(
            { selector: { something_new: {} } },
            { f: { type: 'jsonata', value: '{"a":1}' } },
        );
        const input = el.shadowRoot!.querySelector('ha-ws-typed-input')!;
        expect(input).toBeTruthy();
        expect((input as HTMLElement & { value: string }).value).toBe(
            '{"a":1}',
        );
        expect(changes).toEqual([]);
    });
});

describe('checkbox group value types', () => {
    it('sends numeric options as numbers', async () => {
        const { widget, changes } = await mount({
            selector: { select: { multiple: true, options: [1, 2, 3] } },
        });
        const boxes = widget(
            'ha-ws-checkbox-group',
        ).shadowRoot!.querySelectorAll<HTMLInputElement>('input');
        boxes[1].checked = true;
        boxes[1].dispatchEvent(new Event('change'));
        expect(last(changes)?.value).toEqual([2]);
    });
});

describe('labels', () => {
    it('swaps in late labels without losing input or focus', async () => {
        const form = await mount({ selector: { text: {} } }, {});
        const box = form.input('ha-ws-text-field');
        box.focus();
        await form.type(box, 'hello');
        form.el.labels = {
            fields: { f: { label: 'Translated', description: 'Desc' } },
        };
        await form.el.updateComplete;
        expect(form.el.shadowRoot!.querySelector('label')?.textContent).toBe(
            'Translated',
        );
        expect(
            form.el.shadowRoot!.querySelector('.description')?.textContent,
        ).toContain('Desc');
        expect(last(form.changes)?.value).toBe('hello');
        expect(form.input('ha-ws-text-field').value).toBe('hello');
        expect(form.widget('ha-ws-text-field').matches(':focus-within')).toBe(
            true,
        );
    });

    it('shows a section description as text, never as markup', async () => {
        const form = await mount({ selector: { text: {} } }, {});
        form.el.schema = [
            {
                label: 'Advanced',
                description: 'See {docs} <img src=x onerror=alert(1)>',
                placeholders: { docs: '<b>docs</b>' },
                fields: [{ name: 'f', label: 'F', selector: { text: {} } }],
            },
        ];
        await form.el.updateComplete;
        const description = form.el.shadowRoot!.querySelector(
            'details > .section-description',
        )!;
        expect(description.textContent).toContain(
            'See <b>docs</b> <img src=x onerror=alert(1)>',
        );
        expect(description.querySelector('b, img')).toBeNull();
    });

    it('shows a translated unit over the selector unit', async () => {
        const form = await mount({
            selector: { number: { unit_of_measurement: 'k' } },
        });
        form.el.labels = { units: { f: 'Kelvin' } };
        await form.el.updateComplete;
        expect(
            form.widget('ha-ws-number-field').shadowRoot!.querySelector('.unit')
                ?.textContent,
        ).toBe('Kelvin');
    });
});

describe('filtering by targets', () => {
    async function mountFiltered(
        value: FieldValue,
        targetsFixed = true,
        withData = true,
    ) {
        const fake = installFakeHaDataSource();
        if (withData) {
            fake.set('srv', 'entities', {
                'light.a': {
                    entity_id: 'light.a',
                    state: 'on',
                    attributes: { supported_features: 1 },
                },
            });
        }
        const el = document.createElement('ha-ws-field-form') as HaFieldForm;
        const filter = { supported_features: [4] };
        el.schema = [
            {
                label: '',
                fields: [
                    { name: 'plain', label: 'Plain', selector: { text: null } },
                    {
                        name: 'flash',
                        label: 'Flash',
                        required: true,
                        selector: { text: null },
                        filter,
                    },
                ],
            },
            {
                label: 'More',
                key: 'more',
                fields: [
                    {
                        name: 'extra',
                        label: 'Extra',
                        selector: { text: null },
                        filter,
                    },
                ],
            },
        ];
        el.value = value;
        el.serverId = 'srv';
        el.entityIds = ['light.a'];
        el.targetsFixed = targetsFixed;
        document.body.append(el);
        await el.updateComplete;
        const text = () => el.shadowRoot!.textContent ?? '';
        return { el, fake, text };
    }

    it('hides unsupported fields and the sections only they fill', async () => {
        const { text } = await mountFiltered({});
        expect(text()).toContain('Plain');
        expect(text()).not.toContain('Flash');
        expect(text()).not.toContain('More');
    });

    it('shows every field with dynamic targets or before data loads', async () => {
        expect((await mountFiltered({}, false)).text()).toContain('Flash');
        document.body.innerHTML = '';
        expect((await mountFiltered({}, true, false)).text()).toContain(
            'Flash',
        );
    });

    it('keeps an included field and its section, with a note', async () => {
        const { text } = await mountFiltered({
            extra: { type: 'value', value: 'x' },
        });
        expect(text()).toContain('Extra');
        expect(text()).toContain('Not supported by the current targets');
        expect(text()).not.toContain('Flash');
    });

    it('does not report a hidden, unincluded required field as missing', async () => {
        const events: { name: string; kind: string }[][] = [];
        const fake = installFakeHaDataSource();
        fake.set('srv', 'entities', {
            'light.a': {
                entity_id: 'light.a',
                state: 'on',
                attributes: { supported_features: 1 },
            },
        });
        const el = document.createElement('ha-ws-field-form') as HaFieldForm;
        el.addEventListener('validity-change', (e) =>
            events.push((e as CustomEvent).detail.problems),
        );
        el.schema = [
            {
                label: '',
                fields: [
                    {
                        name: 'flash',
                        label: 'Flash',
                        required: true,
                        selector: { text: null },
                        filter: { supported_features: [4] },
                    },
                ],
            },
        ];
        el.value = {};
        el.serverId = 'srv';
        el.entityIds = ['light.a'];
        el.targetsFixed = true;
        document.body.append(el);
        await el.updateComplete;
        expect(el.shadowRoot!.textContent).not.toContain('Flash');
        expect(events.flat()).toEqual([]);
    });

    it('flags an included unsupported field and keeps it visible', async () => {
        const { text, el } = await mountFiltered({
            extra: { type: 'value', value: 'x' },
        });
        expect(text()).toContain('Extra');
        expect(
            el.shadowRoot!.querySelector('[data-control="extra"]'),
        ).not.toBeNull();
        expect(text()).toContain('Not supported by the current targets');
    });

    it('shows a field once the data arrives', async () => {
        const { el, fake, text } = await mountFiltered({}, true, false);
        expect(text()).toContain('Flash');
        fake.set('srv', 'entities', {
            'light.a': {
                entity_id: 'light.a',
                state: 'on',
                attributes: { supported_features: 1 },
            },
        });
        await el.updateComplete;
        expect(text()).not.toContain('Flash');
    });
});

describe('validation', () => {
    let savedJsonata: typeof jsonata | undefined;

    beforeAll(() => {
        const w = window as unknown as { jsonata?: typeof jsonata };
        savedJsonata = w.jsonata;
        w.jsonata = jsonata;
    });

    afterAll(() => {
        const w = window as unknown as { jsonata?: typeof jsonata };
        if (savedJsonata === undefined) delete w.jsonata;
        else w.jsonata = savedJsonata;
    });

    async function mountValidated(
        fields: Partial<FieldDef>[],
        value: FieldValue = {},
        dataKeys: string[] = [],
    ) {
        const el = document.createElement('ha-ws-field-form') as HaFieldForm;
        const events: { name: string; kind: string }[][] = [];
        el.addEventListener('validity-change', (e) =>
            events.push((e as CustomEvent).detail.problems),
        );
        el.schema = [
            {
                label: '',
                fields: fields.map((f, i) => ({
                    name: `f${i}`,
                    label: `F${i}`,
                    ...f,
                })),
            },
        ];
        el.value = value;
        el.dataKeys = dataKeys;
        document.body.append(el);
        await el.updateComplete;
        const text = () => el.shadowRoot!.textContent ?? '';
        return { el, events, text };
    }

    it('marks a required field with an asterisk, not a hint', async () => {
        const { events, text, el } = await mountValidated([
            { required: true, selector: { text: {} } },
        ]);
        expect(el.shadowRoot!.querySelector('.star')?.textContent).toBe('*');
        expect(el.shadowRoot!.querySelector('.problem')).toBeNull();
        expect(text()).not.toContain('Required');
        expect(events.at(-1)).toMatchObject([{ name: 'f0', kind: 'required' }]);
        expect(el.shadowRoot!.querySelector('[role=alert]')).toBeNull();
    });

    it('counts a required field covered by data holding the key', async () => {
        const { text, events } = await mountValidated(
            [{ required: true, selector: { text: {} } }],
            {},
            ['f0'],
        );
        expect(text()).not.toContain('Required');
        expect(events).toEqual([]);
    });

    it('marks each field the data sets, which stays editable', async () => {
        const { el } = await mountValidated(
            [{ selector: { text: {} } }, { selector: { text: {} } }],
            { f0: { type: 'value', value: 'a' } },
            ['f0'],
        );
        const rows = () =>
            [...el.shadowRoot!.querySelectorAll('.field')].map((row) =>
                row.querySelector('.set-in-data')?.textContent?.trim(),
            );
        expect(rows()).toEqual(['Set in Data', undefined]);
        expect(
            el.shadowRoot!.querySelector('.control')?.hasAttribute('inert'),
        ).toBe(false);

        el.dataKeys = ['f1'];
        await el.updateComplete;
        expect(rows()).toEqual([undefined, 'Set in Data']);
    });

    it('warns of a rejected fixed value and keeps the stored value', async () => {
        const { events, text, el } = await mountValidated(
            [{ selector: { number: { min: 1, max: 5 } } }],
            { f0: { type: 'value', value: 9 } },
        );
        expect(text()).toContain('outside the allowed range');
        expect(events.at(-1)).toMatchObject([{ kind: 'value' }]);
        expect(el.value).toEqual({ f0: { type: 'value', value: 9 } });
    });

    it('shows a red error for a broken JSONata expression', async () => {
        const { events, el } = await mountValidated(
            [{ selector: { text: {} } }],
            { f0: { type: 'jsonata', value: 'foo(' } },
        );
        expect(events.at(-1)).toMatchObject([{ kind: 'expression' }]);
        expect(
            el.shadowRoot!.querySelector('.problem.expression'),
        ).not.toBeNull();
    });

    it('accepts valid JSONata with a regex or comment', async () => {
        for (const value of [
            '$contains(payload, /\\(/)',
            "payload /* don't */",
        ]) {
            const { events, el } = await mountValidated(
                [{ selector: { text: {} } }],
                { f0: { type: 'jsonata', value } },
            );
            expect(events.flat()).toEqual([]);
            expect(
                el.shadowRoot!.querySelector('.problem.expression'),
            ).toBeNull();
        }
    });

    it('flags a syntactically invalid JSONata expression', async () => {
        const { events, el } = await mountValidated(
            [{ selector: { text: {} } }],
            { f0: { type: 'jsonata', value: '(payload]' } },
        );
        expect(events.at(-1)).toMatchObject([{ kind: 'expression' }]);
        expect(
            el.shadowRoot!.querySelector('.problem.expression'),
        ).not.toBeNull();
    });

    it('emits again when the problems clear', async () => {
        const { events, el } = await mountValidated(
            [{ selector: { text: {} } }],
            { f0: { type: 'jsonata', value: 'foo(' } },
        );
        el.value = { f0: { type: 'jsonata', value: 'foo()' } };
        await el.updateComplete;
        expect(events.at(-1)).toEqual([]);
    });
});

describe('source button alignment', () => {
    it('ends every row in the same place, with or without a checkbox', async () => {
        const { el } = await mount({ selector: { text: null } });
        el.schema = [
            {
                label: '',
                fields: [
                    {
                        name: 'a',
                        label: 'A',
                        required: true,
                        selector: { text: null },
                    },
                    { name: 'b', label: 'B', selector: { text: null } },
                ],
            },
        ];
        await el.updateComplete;
        const buttons = [
            ...el.shadowRoot!.querySelectorAll('.control > ha-ws-select'),
        ].map((b) => b.getBoundingClientRect().right);
        expect(buttons).toHaveLength(2);
        expect(buttons[0]).toBeCloseTo(buttons[1], 1);
    });

    it('stays level with the first row of a multiple picker', async () => {
        const { el, widget } = await mount(
            { selector: { entity: { multiple: true } } },
            {
                f: {
                    type: 'value',
                    value: ['light.a', 'light.b', 'light.c'],
                },
            },
        );
        await el.updateComplete;
        const button = el
            .shadowRoot!.querySelector('.control > ha-ws-select')!
            .getBoundingClientRect();
        const picker = widget('ha-ws-entity-selector').getBoundingClientRect();
        const first = widget('ha-ws-entity-selector')
            .shadowRoot!.querySelector('.entry')!
            .getBoundingClientRect();
        expect(button.top).toBeCloseTo(first.top, 0);
        expect(picker.height).toBeGreaterThan(first.height * 3);
    });
});

describe('select with custom_value', () => {
    it('commits typed text that is not an option', async () => {
        const { changes, input, type } = await mount({
            selector: { select: { custom_value: true, options: ['a', 'b'] } },
        });
        const box = input('ha-ws-combobox', 'input');
        await type(box, 'other');
        box.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
        );
        expect(last(changes)).toEqual({ type: 'value', value: 'other' });
    });

    it('shows a button_toggle as a select', async () => {
        const { widget } = await mount({
            selector: { button_toggle: { options: ['x', 'y'] } },
        });
        expect(widget('ha-ws-select')).not.toBeNull();
    });
});

describe('suggestion hints', () => {
    const hint = (el: HTMLElement) =>
        el
            .shadowRoot!.querySelector('ha-ws-property-combobox')!
            .shadowRoot!.querySelector('ha-ws-combobox')!
            .shadowRoot!.querySelector('input')!.placeholder;

    it('says nothing for a selector with no suggestion source', async () => {
        const { el } = await mount({ selector: { theme: null } });
        expect(hint(el)).toBe('');
    });

    it('says so when a state selector has no states to suggest', async () => {
        const { el } = await mount({
            selector: { state: { entity_id: 'light.none' } },
        });
        expect(hint(el)).toBe('No items available.');
    });
});

describe('multiple selectors and checkbox rows', () => {
    it('always has one empty picker below the chosen entities', async () => {
        const { el } = await mount(
            { selector: { entity: { multiple: true } } },
            { f: { type: 'value', value: ['light.a'] } },
        );
        const picker = el.shadowRoot!.querySelector('ha-ws-entity-selector')!;
        await (picker as unknown as { updateComplete: Promise<unknown> })
            .updateComplete;
        const root = picker.shadowRoot!;
        expect(root.querySelectorAll('.entry-field')).toHaveLength(2);
        expect(root.querySelector('button.add')).toBeNull();
    });

    it('shows the options of a multi-select', async () => {
        const { widget } = await mount({
            selector: { select: { multiple: true, options: ['a', 'b'] } },
        });
        const labels = widget(
            'ha-ws-checkbox-group',
        ).shadowRoot!.querySelectorAll<HTMLElement>('.options label');
        expect(labels).toHaveLength(2);
        for (const label of labels) {
            expect(label.getBoundingClientRect().height).toBeGreaterThan(8);
        }
    });
});

describe('boolean row alignment', () => {
    it('centres the value box on the source button beside it', async () => {
        const { el, widget } = await mount({
            required: false,
            selector: { boolean: null },
        });
        const middle = (e: Element) => {
            const r = e.getBoundingClientRect();
            return r.top + r.height / 2;
        };
        const box =
            widget('ha-ws-checkbox').shadowRoot!.querySelector('input')!;
        const source = el.shadowRoot!.querySelector('.control > ha-ws-select')!;
        expect(Math.abs(middle(box) - middle(source))).toBeLessThan(1.5);
    });
});

describe('include checkbox', () => {
    it('comes before the control in tab order and after it on screen', async () => {
        const form = await mount({
            selector: { text: null },
            required: false,
        });
        const row =
            form.el.shadowRoot!.querySelector<HTMLElement>(
                '.tick',
            )!.parentElement!;
        const tick = row.querySelector<HTMLElement>('.tick')!;
        const control = row.querySelector<HTMLElement>('.control')!;

        expect(
            tick.compareDocumentPosition(control) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(tick.getBoundingClientRect().left).toBeGreaterThan(
            control.getBoundingClientRect().left,
        );
    });
});

/** Every element under `root`, through the shadow roots. */
const deep = (root: ParentNode): Element[] =>
    Array.from(root.querySelectorAll('*')).flatMap((el) => [
        el,
        ...(el.shadowRoot ? deep(el.shadowRoot) : []),
    ]);

const boxes = (all: Element[]) =>
    all.filter(
        (el): el is HTMLInputElement | HTMLTextAreaElement =>
            el instanceof HTMLTextAreaElement ||
            (el instanceof HTMLInputElement &&
                el.type !== 'checkbox' &&
                el.type !== 'color'),
    );

const checkboxes = (all: Element[]) =>
    all.filter(
        (el): el is HTMLInputElement =>
            el instanceof HTMLInputElement && el.type === 'checkbox',
    );

/** Whether some box holds text. */
const filled = (all: Element[]) => boxes(all).some((box) => box.value !== '');

/** A picker's field is a button naming each id it holds. */
const names = (all: Element[], value: unknown) =>
    [value as string | string[]]
        .flat()
        .every((id) =>
            all.some(
                (el) => el.matches('button') && el.textContent?.includes(id),
            ),
        );

/** How the controls of a kind show a value, where a filled box isn't it. */
const SHOWS: Partial<
    Record<FieldKind, (all: Element[], value: unknown) => boolean>
> = {
    entity: names,
    area: names,
    device: names,
    floor: names,
    label: names,
    boolean: (all, value) => checkboxes(all)[0]?.checked === value,
    checkboxes: (all) => checkboxes(all).some((box) => box.checked),
    constant: (all) =>
        all.some((el) => el.matches('.constant') && !!el.textContent?.trim()),
    select: (all) =>
        all.some(
            (el) => el.matches('[part~="button"]') && !!el.textContent?.trim(),
        ),
    // a value of several units is the amount box's placeholder
    duration: (all) =>
        boxes(all).some((box) => box.value !== '' || box.placeholder !== ''),
};

/** A value with something in it, which a control must not show as blank. */
const isFilled = (value: unknown) =>
    value !== '' && JSON.stringify(value) !== '[]';

describe('accepted values', () => {
    const rows = Object.entries(FIELD_KIND_SAMPLES).flatMap(([kind, samples]) =>
        samples.flatMap(({ selector, accepted, converted, flagged }) =>
            [
                ...accepted,
                ...(converted ?? []).map(([, stored]) => stored),
                ...(flagged ?? []),
            ]
                .filter(isFilled)
                .map((value) => ({
                    kind: kind as FieldKind,
                    selector,
                    value,
                    name: `${kind} ${JSON.stringify(value)}`,
                })),
        ),
    );

    it.each(rows)('shows $name', async ({ kind, selector, value }) => {
        const { widget } = await mount(
            { selector },
            { f: { type: 'value', value } },
        );
        const shows = SHOWS[kind] ?? filled;
        await expect
            .poll(() => shows(deep(widget('.widget')), value))
            .toBe(true);
    });
});

// the other way round: a rejected date or time is one the box can't show
describe('rejected dates and times', () => {
    const rows = (['date', 'time', 'datetime'] as const).flatMap((kind) =>
        FIELD_KIND_SAMPLES[kind].flatMap(({ selector, rejected }) =>
            rejected
                .filter((value) => typeof value === 'string')
                .map((value) => ({
                    selector,
                    value,
                    name: `${kind} ${JSON.stringify(value)}`,
                })),
        ),
    );

    it.each(rows)('leaves $name blank', async ({ selector, value }) => {
        const { input } = await mount(
            { selector },
            { f: { type: 'value', value } },
        );
        expect(input('ha-ws-datetime-field').value).toBe('');
    });
});

// no warning, so the control has to show what is sent
describe('values shown as stored', () => {
    const rows = Object.entries(FIELD_KIND_SAMPLES).flatMap(([kind, samples]) =>
        samples.flatMap(({ selector, shown = [] }) =>
            shown.map((value) => ({
                selector,
                value,
                name: `${kind} ${JSON.stringify(value)}`,
            })),
        ),
    );

    it.each(rows)(
        'shows $name without a warning',
        async ({ selector, value }) => {
            const { el, widget, changes } = await mount(
                { selector },
                { f: { type: 'value', value } },
            );
            // a JSON box writes JSON, a number box the text of the value
            const text =
                typeof value !== 'object'
                    ? String(value)
                    : JSON.stringify(value);
            await expect
                .poll(() =>
                    boxes(deep(widget('.widget'))).map((box) => box.value),
                )
                .toContain(text);
            expect(el.shadowRoot!.querySelector('.problem.value')).toBeNull();
            expect(changes).toEqual([]);
        },
    );
});

describe('a label that wraps', () => {
    it('leaves the description right under the input', async () => {
        // a value over the maximum adds a warning above the description
        const { el, widget } = await mount(
            {
                selector: { number: { max: 300 } },
                label: 'Minimum recommended nozzle temperature',
                description: 'The lowest temperature to print at.',
            },
            { f: { type: 'value', value: 999 } },
        );
        // the label column of a wide tray: the test viewport is narrow, and
        // WebKit doesn't always resize it on request
        const wide = document.createElement('style');
        wide.textContent = `.line { flex-direction: row !important }
            .name { flex-basis: 100px !important }`;
        el.shadowRoot!.append(wide);
        const rect = (selector: string) =>
            el.shadowRoot!.querySelector(selector)!.getBoundingClientRect();
        const input = widget('ha-ws-number-field').getBoundingClientRect();
        const description = rect('.description');
        expect(rect('.name').height).toBeGreaterThan(input.height * 2);
        const warning = rect('.problem.value');
        expect(warning.top - input.bottom).toBeLessThanOrEqual(4);
        expect(description.top - warning.bottom).toBeLessThanOrEqual(4);
        expect(description.left).toBe(input.left);
        // the label still keeps the next field below it
        expect(rect('.field').bottom).toBeGreaterThanOrEqual(
            rect('.name').bottom,
        );
    });
});

describe('source focus', () => {
    it('moves to the control of the source picked', async () => {
        const { el } = await mount(
            { selector: { text: null } },
            { f: { type: 'value', value: 'x' } },
        );
        const shadow = el.shadowRoot!;
        const focused = (selector: string) => () =>
            shadow.querySelector(selector)?.matches(':focus-within') ?? false;

        await userEvent.click(shadow.querySelector('.control > ha-ws-select')!);
        await userEvent.keyboard('{ArrowDown}{Enter}');
        await expect.poll(focused('ha-ws-typed-input')).toBe(true);
    });
});
