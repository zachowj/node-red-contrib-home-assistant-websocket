import './HaFieldForm.js';

import { afterEach, describe, expect, it } from 'vitest';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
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

describe('duration', () => {
    it('is one hh:mm:ss box and stores an object', async () => {
        const { widget, input, type, changes } = await mount({
            selector: { duration: {} },
        });
        expect(
            widget('ha-ws-duration-field').shadowRoot!.querySelectorAll(
                'input',
            ),
        ).toHaveLength(1);
        await type(input('ha-ws-duration-field'), '00:05:00');
        expect(last(changes)).toEqual({
            type: 'value',
            value: { hours: 0, minutes: 5, seconds: 0 },
        });
    });

    it('adds a days box only when allowed, and sends nothing for bad text', async () => {
        const { widget, input, type, changes } = await mount({
            selector: { duration: { enable_day: true } },
        });
        const boxes = widget(
            'ha-ws-duration-field',
        ).shadowRoot!.querySelectorAll('input');
        expect(boxes).toHaveLength(2);
        await type(input('ha-ws-duration-field'), '1:2');
        expect(changes).toEqual([]);
        await type(input('ha-ws-duration-field'), '01:02:03');
        await type(boxes[0], '2');
        expect(last(changes)?.value).toEqual({
            days: 2,
            hours: 1,
            minutes: 2,
            seconds: 3,
        });
    });
});

describe('duration extras', () => {
    it('takes milliseconds only when enabled', async () => {
        const { input, type, changes } = await mount({
            selector: { duration: { enable_millisecond: true } },
        });
        expect(input('ha-ws-duration-field').placeholder).toBe('hh:mm:ss.mmm');
        await type(input('ha-ws-duration-field'), '00:00:02.5');
        expect(last(changes)?.value).toEqual({
            hours: 0,
            minutes: 0,
            seconds: 2,
            milliseconds: 500,
        });
    });

    it('rejects milliseconds when not enabled', async () => {
        const { input, type, changes } = await mount({
            selector: { duration: {} },
        });
        await type(input('ha-ws-duration-field'), '00:00:02.5');
        expect(changes).toEqual([]);
    });

    it('takes a negative duration only when allowed', async () => {
        const off = await mount({ selector: { duration: {} } });
        await off.type(off.input('ha-ws-duration-field'), '-00:05:00');
        expect(off.changes).toEqual([]);
        document.body.innerHTML = '';

        const on = await mount({
            selector: { duration: { allow_negative: true } },
        });
        await on.type(on.input('ha-ws-duration-field'), '-00:05:00');
        expect(last(on.changes)?.value).toEqual({
            hours: 0,
            minutes: -5,
            seconds: 0,
        });
    });

    it('shows a stored negative duration', async () => {
        const { input } = await mount(
            { selector: { duration: { allow_negative: true } } },
            { f: { type: 'value', value: { minutes: -5 } } },
        );
        expect(input('ha-ws-duration-field').value).toBe('-00:05:00');
    });

    it('allows negative days only when allowed', async () => {
        const { widget, type, changes, input } = await mount({
            selector: { duration: { enable_day: true, allow_negative: true } },
        });
        await type(input('ha-ws-duration-field'), '01:00:00');
        const days = widget('ha-ws-duration-field').shadowRoot!.querySelector(
            'input.days',
        ) as HTMLInputElement;
        expect(days.min).toBe('');
        await type(days, '-1');
        expect(last(changes)?.value).toMatchObject({ days: -1 });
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
                    items: string[];
                }
            ).items,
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
                    items: string[];
                }
            ).items,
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
    const area = (widget: (tag: string) => HTMLElement) =>
        widget(
            'ha-ws-structured-field',
        ).shadowRoot!.querySelector<HTMLTextAreaElement>('textarea')!;

    it('start on the JSON/YAML widget with an empty object', async () => {
        for (const kind of ['object', 'target', 'location', 'media', 'file']) {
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

    it('stores parsed YAML and JSON, and shows a stored object unchanged', async () => {
        const { widget, el, changes } = await mount(
            { selector: { object: {} } },
            { f: { type: 'value', value: { a: [1], b: 'x' } } },
        );
        expect(area(widget).value).toBe('a:\n  - 1\nb: x\n');
        expect(changes).toEqual([]);
        area(widget).value = '{"c": true}';
        area(widget).dispatchEvent(new Event('input', { bubbles: true }));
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
        area(widget).value = '{"latitude": ';
        area(widget).dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(last(changes)).toEqual({
            type: 'value',
            value: '{"latitude": ',
        });
        expect(area(widget).value).toBe('{"latitude": ');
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
});
