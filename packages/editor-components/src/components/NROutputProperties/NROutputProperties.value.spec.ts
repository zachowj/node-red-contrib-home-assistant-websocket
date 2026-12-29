// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { TypedInputType } from '../NRTypedInput/NRTypedInput.js';
import type {
    NROutputProperties,
    OutputProperty,
} from './NROutputProperties.js';

beforeAll(() => {
    installRedTranslate();
    // jsdom has none; the select's listbox watches its size
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
});
afterEach(() => {
    document.body.innerHTML = '';
});

const fixed = (value: string, label: string): TypedInputType => ({
    value,
    label,
    hasValue: false,
});

/** The node editors' custom types, under the names they ask for them by. */
const CUSTOM_TYPES: Record<string, TypedInputType> = {
    config: { value: 'config', label: 'config.', hasValue: true },
    deviceId: fixed('deviceId', 'device id'),
    entity: fixed('entity', 'entity'),
    entityId: fixed('triggerId', 'entity id'),
    entityState: {
        ...fixed('entityState', 'entity state'),
        options: [
            { value: 'string', label: 'as string' },
            { value: 'number', label: 'as number' },
        ],
    },
    eventData: fixed('eventData', 'event data'),
    headers: fixed('headers', 'headers'),
    params: fixed('params', 'params'),
    prevEntity: fixed('prevEntity', 'previous entity'),
    previousValue: fixed('previousValue', 'previous value'),
    results: fixed('results', 'results'),
    receivedData: fixed('data', 'received data'),
    sentData: fixed('data', 'sent data'),
    tagId: fixed('triggerId', 'tag id'),
    timeSinceChangedMs: fixed('timeSinceChangedMs', 'time since changed (ms)'),
    triggerId: fixed('triggerId', 'trigger id'),
    value: fixed('value', 'value'),
    calendarItem: fixed('calendarItem', 'calendar item'),
};

const row = (overrides: Partial<OutputProperty> = {}): OutputProperty => ({
    property: 'payload',
    propertyType: 'msg',
    value: '',
    valueType: 'str',
    ...overrides,
});

const load = () => import('./NROutputProperties.js');

async function mount(props: Partial<NROutputProperties> = {}) {
    await load();
    const el = document.createElement(
        'ha-ws-output-properties',
    ) as NROutputProperties;
    const events: OutputProperty[][] = [];
    el.addEventListener('change', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    Object.assign(el, props);
    document.body.append(el);
    await settle(el);
    return { el, events };
}

/** Waits for the element, its list and every control in the rows. */
async function settle(el: Element & { updateComplete?: Promise<unknown> }) {
    await el.updateComplete;
    for (const child of el.shadowRoot?.querySelectorAll('*') ?? []) {
        if (child.shadowRoot) await settle(child);
    }
}

const inside = <T extends Element = HTMLElement>(
    el: Element,
    selector: string,
) => [...el.shadowRoot!.querySelectorAll<T>(selector)];

const list = (el: NROutputProperties) => inside(el, 'ha-ws-editable-list')[0];
const rows = (el: NROutputProperties) => inside(list(el), '.row');

/** A row's [property, value] typed inputs. */
const inputs = (el: NROutputProperties, index = 0) =>
    [...rows(el)[index].querySelectorAll('ha-ws-typed-input')] as HTMLElement[];

/** A user's pick from a typed input's type or option select. */
async function pick(
    el: NROutputProperties,
    select: string,
    value: string,
): Promise<void> {
    inside(inputs(el)[1], select)[0].dispatchEvent(
        new CustomEvent('value-changed', { detail: { value } }),
    );
    await settle(el);
}

async function click(el: NROutputProperties, selector: string) {
    inside(list(el), selector)[0].click();
    await settle(el);
}

/** The label of the type a typed input shows as picked. */
function typeShown(input: Element): string | undefined {
    const select = inside(input, 'ha-ws-select.type-select')[0] as Element & {
        value: string;
        items: { value: string; label: string }[];
    };
    return select.items.find((item) => item.value === select.value)?.label;
}

describe('ha-ws-output-properties value contract', () => {
    // runs first: the element must not be defined yet
    it('keeps a value set before it is defined, without events', async () => {
        const el = document.createElement(
            'ha-ws-output-properties',
        ) as NROutputProperties;
        const events: Event[] = [];
        el.addEventListener('change', (e) => events.push(e));
        document.body.append(el);
        el.value = [row()];
        expect(customElements.get('ha-ws-output-properties')).toBeUndefined();

        await load();
        await settle(el);

        expect(el.value).toEqual([row()]);
        expect(rows(el)).toHaveLength(1);
        expect(events).toEqual([]);
    });

    it.each(Object.entries(CUSTOM_TYPES))(
        'keeps a %s row as stored',
        async (_name, type) => {
            const stored = [row({ valueType: type.value })];
            const before = structuredClone(stored);
            const { el, events } = await mount({
                valueTypes: [type, 'str'],
                value: stored,
            });

            expect(el.value).toEqual(before);
            expect(typeShown(inputs(el)[1])).toBe(type.label);
            expect(events).toEqual([]);
        },
    );

    it('keeps an unknown type, shown as unavailable', async () => {
        const stored = [row({ valueType: 'mystery', value: 'x' })];
        const { el, events } = await mount({ value: stored });

        expect(el.value).toEqual([row({ valueType: 'mystery', value: 'x' })]);
        expect(typeShown(inputs(el)[1])).toBe('mystery (unavailable)');
        expect(events).toEqual([]);
    });

    it('never rewrites a row when the offered types change', async () => {
        const stored = [row({ valueType: 'deviceId' })];
        const { el, events } = await mount({
            valueTypes: [CUSTOM_TYPES.deviceId, 'str'],
            value: stored,
        });

        el.valueTypes = [CUSTOM_TYPES.results, 'str'];
        await settle(el);
        expect(typeShown(inputs(el)[1])).toBe('deviceId (unavailable)');

        el.valueTypes = [CUSTOM_TYPES.deviceId, 'str'];
        await settle(el);
        expect(typeShown(inputs(el)[1])).toBe('device id');
        expect(el.value).toEqual([row({ valueType: 'deviceId' })]);
        expect(events).toEqual([]);
    });

    it('keeps a row that lacks fields, and fields it does not know', async () => {
        const stored = [{ property: 'payload', extra: 1 } as never];
        const { el } = await mount({ value: stored });

        expect(rows(el)).toHaveLength(1);
        expect(el.value).toEqual([{ property: 'payload', extra: 1 }]);
    });

    it.each(Object.entries(CUSTOM_TYPES))(
        'stores what the %s type says when the user picks it',
        async (_name, type) => {
            const { el, events } = await mount({
                valueTypes: ['str', type],
                value: [row()],
            });

            await pick(el, 'ha-ws-select.type-select', type.value);

            expect(el.value[0].valueType).toBe(type.value);
            expect(events).toEqual([el.value]);
        },
    );

    it('stores a picked option of a type that has no value of its own', async () => {
        const { el } = await mount({
            valueTypes: [CUSTOM_TYPES.entityState],
            value: [row({ valueType: 'entityState', value: 'string' })],
        });

        await pick(el, 'ha-ws-select.option-select', 'number');

        expect(el.value).toEqual([
            row({ valueType: 'entityState', value: 'number' }),
        ]);
    });

    it('stores what the user types on either side', async () => {
        const { el, events } = await mount({
            propertyTypes: ['str'],
            value: [row({ propertyType: 'str' }), row({ property: 'other' })],
        });
        const type = async (side: number, text: string) => {
            const input = inside<HTMLInputElement>(
                inputs(el)[side],
                'input',
            )[0];
            input.value = text;
            input.dispatchEvent(new Event('input'));
            await settle(el);
        };

        await type(0, 'topic');
        await type(1, 'hello');

        const expected = [
            row({ propertyType: 'str', property: 'topic', value: 'hello' }),
            row({ property: 'other' }),
        ];
        expect(el.value).toEqual(expected);
        expect(events).toHaveLength(2);
        expect(events[1]).toEqual(expected);
    });

    it('adds a row of the default value type', async () => {
        const { el, events } = await mount({
            propertyTypes: ['flow', 'global'],
            valueTypes: [CUSTOM_TYPES.entity, 'str'],
            defaultValueType: 'entity',
        });

        await click(el, '.add');

        expect(el.value).toEqual([
            {
                property: '',
                propertyType: 'flow',
                value: '',
                valueType: 'entity',
            },
        ]);
        expect(typeShown(inputs(el)[1])).toBe('entity');
        expect(events).toEqual([el.value]);
    });

    it.each([
        ['bool', 'bool', 'true'],
        ['date', 'date', ''],
        [CUSTOM_TYPES.entityState, 'entityState', 'string'],
    ])(
        'gives a new %s row the value its picker shows',
        async (type, valueType, value) => {
            const { el } = await mount({
                valueTypes: [type],
                defaultValueType: valueType,
            });

            await click(el, '.add');

            expect(el.value[0].value).toBe(value);
        },
    );

    it('takes the default value type from its attribute', async () => {
        await load();
        document.body.innerHTML =
            '<ha-ws-output-properties default-value-type="num">';
        const el = document.body.firstElementChild as NROutputProperties;
        await settle(el);

        await click(el, '.add');

        expect(el.value[0].valueType).toBe('num');
    });

    it('removes a row', async () => {
        const { el, events } = await mount({
            value: [row(), row({ property: 'other' })],
        });

        await click(el, '.remove');

        expect(el.value).toEqual([row({ property: 'other' })]);
        expect(events).toEqual([el.value]);
    });

    it('is a sortable list with translated labels', async () => {
        const { el } = await mount({ value: [row()] });

        expect(inside(list(el), '.title')[0].textContent).toBe(
            'Output properties',
        );
        expect(inside(list(el), '.handle')).toHaveLength(1);
        expect(
            inputs(el).map((i) => (i as never as { label: string }).label),
        ).toEqual(['Property', 'Value']);

        el.showHeader = false;
        await settle(el);
        expect(inside(list(el), '.title')).toEqual([]);
    });
});

describe('ha-ws-output-properties defaults', () => {
    const row = (property: string): OutputProperty => ({
        property,
        propertyType: 'msg',
        value: '',
        valueType: 'str',
    });

    async function mount(value: OutputProperty[]) {
        await import('./NROutputProperties.js');
        const el = document.createElement('ha-ws-output-properties');
        el.value = value;
        const changed = vi.fn();
        el.addEventListener('change', changed);
        document.body.append(el);
        return { el, changed };
    }

    it('leaves the rows alone when first set', async () => {
        const { el } = await mount([row('a')]);

        el.defaults = [row('b')];

        expect(el.defaults).toEqual([row('b')]);
        expect(el.value).toEqual([row('a')]);
    });

    it('moves rows at the old defaults to the new ones, without an event', async () => {
        // a stored row's keys can be in another order
        const stored = {
            valueType: 'str',
            value: '',
            propertyType: 'msg',
            property: 'a',
        };
        const { el, changed } = await mount([stored]);
        el.defaults = [row('a')];

        el.defaults = [];
        expect(el.value).toEqual([]);
        el.defaults = [row('b')];
        expect(el.value).toEqual([row('b')]);
        expect(changed).not.toHaveBeenCalled();
    });

    it('leaves edited rows alone', async () => {
        const { el } = await mount([row('mine')]);
        el.defaults = [row('a')];

        el.defaults = [row('b')];

        expect(el.value).toEqual([row('mine')]);
    });

    it('keeps the value when set to the same defaults again', async () => {
        const value = [row('a')];
        const { el } = await mount(value);
        el.defaults = [row('a')];

        el.defaults = [row('a')];

        expect(el.value).toBe(value);
    });
});
