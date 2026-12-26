import './HaFieldForm.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import {
    host,
    pick,
    type SelectLike,
    shadow,
} from '../../test-helpers/play.js';
import { initialValue } from '../../utils/field-kind.js';
import {
    type FieldDef,
    type FieldSection,
    type FieldValue,
} from '../../utils/field-schema.js';
import type { HaFieldForm } from './HaFieldForm.js';

interface Args {
    schema: FieldSection[];
    value: FieldValue;
    onChange?: (value: FieldValue) => void;
}

/** Registries and entities the pickers and state suggestions draw on. */
function seed() {
    const fake = installFakeHaDataSource();
    const entity = (
        id: string,
        state: string,
        attributes: Record<string, unknown>,
    ) =>
        [
            id,
            {
                entity_id: id,
                state,
                attributes,
                attribute_names: Object.keys(attributes).sort(),
            },
        ] as const;
    fake.set(
        'demo',
        'entities',
        Object.fromEntries([
            entity('light.kitchen', 'on', {
                friendly_name: 'Kitchen light',
                supported_features: 44,
                effect_list: ['colorloop', 'random'],
            }),
            entity('light.bedroom', 'off', {
                friendly_name: 'Bedroom light',
                supported_features: 0,
            }),
            entity('switch.kettle', 'on', { friendly_name: 'Kettle' }),
            entity('climate.hall', 'heat', {
                friendly_name: 'Hall thermostat',
                hvac_modes: ['off', 'heat', 'cool'],
            }),
            entity('sensor.temperature', '21.5', {
                state_class: 'measurement',
                friendly_name: 'Temperature',
                device_class: 'temperature',
            }),
            entity('sensor.humidity', '48', {
                friendly_name: 'Humidity',
                device_class: 'humidity',
            }),
        ]),
    );
    fake.set('demo', 'configEntries', [
        { id: '01JH0V6Q2M', name: 'Attic bridge', domain: 'hue' },
        { id: '01JH0V7R8T', name: 'Garage bridge', domain: 'hue' },
        { id: '01JH0V9X4B', name: 'Mailbox', domain: 'imap' },
    ]);
    fake.set('demo', 'themes', [
        { id: 'Nord', name: 'Nord' },
        { id: 'Solarized', name: 'Solarized' },
    ]);
    fake.set('demo', 'conversationAgents', [
        { id: 'conversation.home_assistant', name: 'Home Assistant' },
    ]);
    fake.set('demo', 'apps', [
        { id: 'core_ssh', name: 'Terminal & SSH' },
        { id: 'a0d7b954_nodered', name: 'Node-RED' },
    ]);
    fake.set('demo', 'icons', {
        components: {},
        entities: {},
        named: { 'mdi:square': 'M3 3h18v18H3z' },
    });
    fake.set('demo', 'floors', [
        { floor_id: 'ground', name: 'Ground floor' },
        { floor_id: 'upstairs', name: 'Upstairs' },
    ]);
    fake.set('demo', 'areas', [
        { area_id: 'kitchen', name: 'Kitchen', floor_id: 'ground' },
        { area_id: 'bedroom', name: 'Bedroom', floor_id: 'upstairs' },
    ]);
    fake.set('demo', 'devices', [
        { id: '4f1c2a', name: 'Ceiling light', area_id: 'kitchen' },
        { id: '9b7e03', name: 'Smart plug', name_by_user: 'Kettle' },
    ]);
    fake.set('demo', 'labels', [
        { label_id: 'night', name: 'Night mode' },
        { label_id: 'heating', name: 'Heating' },
    ]);
    return fake;
}

/**
 * What picking the action fills in: a dropdown starts on its first option, so
 * the stories show it that way unless they store a value of their own.
 */
function withInitialValues(
    schema: FieldSection[],
    value: FieldValue,
): FieldValue {
    const filled: FieldValue = { ...value };
    for (const { fields } of schema) {
        for (const field of fields) {
            const initial = initialValue(field);
            if (
                field.required &&
                initial !== undefined &&
                !filled[field.name]
            ) {
                filled[field.name] = { type: 'value', value: initial };
            }
        }
    }
    return filled;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Field form/Selectors',
    args: { value: {}, onChange: fn() },
    beforeEach: () => {
        seed();
    },
    render: (args) =>
        html`<ha-ws-field-form
            server-id="demo"
            .schema=${args.schema}
            .value=${withInitialValues(args.schema, args.value)}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-field-form>`,
};
export default meta;

type Story = StoryObj<Args>;

/** One section holding the given fields, optional unless they say otherwise. */
const fields = (...list: FieldDef[]): FieldSection[] => [
    { label: '', fields: list },
];

/** A field that shows its widget at once, with no include checkbox. */
const required = (field: FieldDef): FieldDef => ({ ...field, required: true });

const form = (canvasElement: HTMLElement) =>
    host<HaFieldForm>(canvasElement, 'ha-ws-field-form');

const ready = (el: HaFieldForm) =>
    waitFor(() =>
        expect(el.shadowRoot?.querySelector('.control')).toBeTruthy(),
    );

/* ----------------------------------------------------------------- basics */

export const BooleanField: Story = {
    args: {
        schema: fields(
            {
                name: 'flash',
                label: 'Flash',
                description: 'Optional: an unticked field is not sent.',
                selector: { boolean: null },
            },
            {
                name: 'transition_on',
                label: 'Default true',
                description: 'A boolean defaulting to true has no checkbox.',
                default: true,
                selector: { boolean: null },
            },
        ),
    },
};

export const NumberField: Story = {
    args: {
        schema: fields(
            required({
                name: 'brightness',
                label: 'Brightness (range)',
                selector: { number: { min: 0, max: 255 } },
            }),
            required({
                name: 'temperature',
                label: 'Temperature (unit, step)',
                selector: {
                    number: {
                        min: 5,
                        max: 30,
                        step: 0.5,
                        unit_of_measurement: '°C',
                    },
                },
            }),
            required({
                name: 'volume',
                label: 'Slider mode is ignored',
                selector: {
                    number: { min: 0, max: 1, step: 0.1, mode: 'slider' },
                },
            }),
            required({
                name: 'count',
                label: 'No range',
                selector: { number: null },
            }),
        ),
        value: { volume: { type: 'value', value: 2 } },
    },
};

export const Text: Story = {
    args: {
        schema: fields(
            required({
                name: 'message',
                label: 'Plain text',
                selector: { text: null },
            }),
            required({
                name: 'password',
                label: 'Type password',
                selector: { text: { type: 'password' } },
            }),
            required({
                name: 'email',
                label: 'Type email',
                selector: { text: { type: 'email' } },
            }),
            required({
                name: 'weight',
                label: 'Prefix and suffix',
                selector: { text: { prefix: '~', suffix: 'kg' } },
            }),
        ),
    },
};

export const TextMultiple: Story = {
    args: {
        schema: fields(
            required({
                name: 'tags',
                label: 'Text, multiple',
                selector: { text: { multiple: true } },
            }),
            required({
                name: 'urls',
                label: 'Multiple with type',
                selector: { text: { multiple: true, type: 'url' } },
            }),
        ),
        value: { tags: { type: 'value', value: ['one', 'two'] } },
    },
};

export const Template: Story = {
    args: {
        schema: fields(
            required({
                name: 'value_template',
                label: 'Template selector',
                description: 'Sent exactly as written, never rendered here.',
                selector: { template: null },
            }),
            required({
                name: 'notes',
                label: 'Multiline text',
                selector: { text: { multiline: true } },
            }),
        ),
        value: {
            value_template: {
                type: 'value',
                value: '{{ states("sensor.temperature") | float > 20 }}',
            },
        },
    },
};

/* ----------------------------------------------------------------- select */

const options = [
    { value: 'heat', label: 'Heat' },
    { value: 'cool', label: 'Cool' },
    { value: 'auto', label: 'Auto' },
];

export const Select: Story = {
    args: {
        schema: fields(
            required({
                name: 'mode',
                label: 'Options with labels',
                selector: { select: { options } },
            }),
            required({
                name: 'plain',
                label: 'Plain string options',
                selector: { select: { options: ['one', 'two', 'three'] } },
            }),
            required({
                name: 'sorted',
                label: 'Sorted by label',
                selector: {
                    select: {
                        sort: true,
                        options: [
                            { value: 'c', label: 'Charlie' },
                            { value: 'a', label: 'Alpha' },
                            { value: 'b', label: 'Bravo' },
                        ],
                    },
                },
            }),
            required({
                name: 'custom',
                label: 'Custom value allowed',
                selector: { select: { custom_value: true, options } },
            }),
            required({
                name: 'toggle',
                label: 'Button toggle (shown as a select)',
                selector: { button_toggle: { options } },
            }),
        ),
    },
};

export const SelectMultiple: Story = {
    args: {
        schema: fields(
            required({
                name: 'modes',
                label: 'Multiple: checkbox rows',
                selector: { select: { multiple: true, options } },
            }),
        ),
        value: { modes: { type: 'value', value: ['cool'] } },
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        await ready(el);
        const group = shadow(el, 'ha-ws-checkbox-group');
        const boxes = Array.from(
            group.shadowRoot!.querySelectorAll<HTMLInputElement>('input'),
        );
        await userEvent.click(boxes[0]);
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith({
                modes: { type: 'value', value: ['heat', 'cool'] },
            }),
        );
    },
};

export const SelectUnknownOption: Story = {
    name: 'Select: stored option not in the list',
    args: {
        schema: fields(
            required({
                name: 'mode',
                label: 'Mode',
                selector: { select: { options } },
            }),
        ),
        value: { mode: { type: 'value', value: 'dry' } },
    },
};

export const Constant: Story = {
    args: {
        schema: fields(
            required({
                name: 'confirm',
                label: 'Constant',
                selector: { constant: { value: true, label: 'Enabled' } },
            }),
        ),
    },
};

/* ---------------------------------------------------------------- pickers */

export const Entity: Story = {
    args: {
        schema: fields(
            required({
                name: 'any',
                label: 'Any entity',
                selector: { entity: null },
            }),
            required({
                name: 'domain',
                label: 'Legacy domain',
                selector: { entity: { domain: 'light' } },
            }),
            required({
                name: 'multi',
                label: 'Multiple',
                selector: { entity: { multiple: true } },
            }),
        ),
    },
};

export const EntityFilter: Story = {
    args: {
        schema: fields(
            required({
                name: 'filter_domain',
                label: 'filter.domain (list)',
                selector: {
                    entity: { filter: { domain: ['light', 'switch'] } },
                },
            }),
            required({
                name: 'filter_class',
                label: 'filter.device_class',
                selector: {
                    entity: {
                        filter: {
                            domain: 'sensor',
                            device_class: 'temperature',
                        },
                    },
                },
            }),
            required({
                name: 'filter_features',
                label: 'filter.supported_features',
                selector: {
                    entity: {
                        filter: { domain: 'light', supported_features: [4] },
                    },
                },
            }),
            required({
                name: 'filter_alternatives',
                label: 'Several filter entries (any matches)',
                selector: {
                    entity: {
                        filter: [{ domain: 'climate' }, { domain: 'switch' }],
                    },
                },
            }),
            required({
                name: 'include',
                label: 'include_entities',
                selector: {
                    entity: {
                        include_entities: ['light.kitchen', 'switch.kettle'],
                    },
                },
            }),
            required({
                name: 'exclude',
                label: 'exclude_entities',
                selector: {
                    entity: {
                        domain: 'light',
                        exclude_entities: ['light.bedroom'],
                    },
                },
            }),
        ),
    },
};

export const Registries: Story = {
    args: {
        schema: fields(
            required({
                name: 'area',
                label: 'Area',
                selector: { area: null },
            }),
            required({
                name: 'device',
                label: 'Device',
                selector: { device: null },
            }),
            required({
                name: 'floor',
                label: 'Floor',
                selector: { floor: null },
            }),
            required({
                name: 'label',
                label: 'Label',
                selector: { label: null },
            }),
        ),
    },
};

export const RegistriesMultiple: Story = {
    args: {
        schema: fields(
            required({
                name: 'areas',
                label: 'Areas, multiple',
                selector: { area: { multiple: true } },
            }),
            required({
                name: 'devices',
                label: 'Devices, multiple',
                selector: { device: { multiple: true } },
            }),
            required({
                name: 'floors',
                label: 'Floors, multiple',
                selector: { floor: { multiple: true } },
            }),
            required({
                name: 'labels',
                label: 'Labels, multiple',
                selector: { label: { multiple: true } },
            }),
        ),
    },
};

/* ------------------------------------------------- string-id suggestions */

export const Suggestions: Story = {
    args: {
        schema: fields(
            required({
                name: 'state',
                label: 'State (of named entity)',
                selector: { state: { entity_id: 'climate.hall' } },
            }),
            required({
                name: 'attr_state',
                label: 'State of an attribute',
                selector: {
                    state: {
                        entity_id: 'light.kitchen',
                        attribute: 'effect_list',
                    },
                },
            }),
            required({
                name: 'config_entry',
                label: 'Config entry',
                selector: { config_entry: { integration: 'hue' } },
            }),
            required({
                name: 'theme',
                label: 'Theme',
                selector: { theme: null },
            }),
            required({
                name: 'language',
                label: 'Language',
                selector: { language: null },
            }),
            required({ name: 'icon', label: 'Icon', selector: { icon: null } }),
            required({
                name: 'addon',
                label: 'Add-on',
                selector: { addon: null },
            }),
            required({ name: 'app', label: 'App', selector: { app: null } }),
            required({
                name: 'country',
                label: 'Country',
                selector: { country: { countries: ['DE', 'NL', 'US'] } },
            }),
            required({
                name: 'backup_location',
                label: 'Backup location',
                selector: { backup_location: null },
            }),
            required({
                name: 'conversation_agent',
                label: 'Conversation agent',
                selector: { conversation_agent: null },
            }),
            required({
                name: 'assist_pipeline',
                label: 'Assist pipeline',
                selector: { assist_pipeline: null },
            }),
            required({
                name: 'statistic',
                label: 'Statistic',
                selector: { statistic: { multiple: true } },
            }),
            required({
                name: 'attribute',
                label: 'Attribute',
                selector: { attribute: { entity_id: 'light.kitchen' } },
            }),
        ),
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const form = host<HaFieldForm>(canvasElement, 'ha-ws-field-form');
        const row = shadow<HTMLElement>(form, '[data-control="config_entry"]');
        const combobox = shadow<HTMLElement>(row, 'ha-ws-combobox');
        const input = shadow<HTMLInputElement>(combobox, 'input');
        await userEvent.click(input);
        const options = () => [
            ...combobox.shadowRoot!.querySelectorAll<HTMLElement>(
                '[role="option"]',
            ),
        ];
        // only those of the selector's integration
        await waitFor(() => expect(options()).toHaveLength(2));
        await userEvent.click(options()[0]);
        expect(args.onChange).toHaveBeenLastCalledWith(
            expect.objectContaining({
                config_entry: { type: 'value', value: '01JH0V6Q2M' },
            }),
        );
        await waitFor(() =>
            expect(shadow(row, '#helper').textContent).toBe('Attic bridge'),
        );
    },
};

/* ----------------------------------------------------------- date and time */

export const DateAndTime: Story = {
    args: {
        schema: fields(
            required({ name: 'date', label: 'Date', selector: { date: null } }),
            required({ name: 'time', label: 'Time', selector: { time: null } }),
            required({
                name: 'datetime',
                label: 'Date and time',
                selector: { datetime: null },
            }),
        ),
        value: {
            date: { type: 'value', value: '2026-12-17' },
            time: { type: 'value', value: '07:30:00' },
        },
    },
};

export const Duration: Story = {
    args: {
        schema: fields(
            required({
                name: 'plain',
                label: 'Amount and unit',
                selector: { duration: null },
            }),
            required({
                name: 'days',
                label: 'enable_day (adds days)',
                selector: { duration: { enable_day: true } },
            }),
            required({
                name: 'ms',
                label: 'enable_millisecond (adds ms)',
                selector: { duration: { enable_millisecond: true } },
            }),
            required({
                name: 'negative',
                label: 'allow_negative (no minimum)',
                selector: { duration: { allow_negative: true } },
            }),
        ),
        value: {
            plain: { type: 'value', value: { minutes: 5 } },
            days: {
                type: 'value',
                value: { hours: 1, minutes: 5, seconds: 30 },
            },
            ms: { type: 'value', value: { milliseconds: 250 } },
            negative: { type: 'value', value: { minutes: -5 } },
        },
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        await ready(el);
        const field = shadow(el, 'ha-ws-duration-field');
        await pick(
            userEvent,
            shadow<SelectLike>(field, 'ha-ws-select'),
            'hours',
        );
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    plain: { type: 'value', value: { hours: 5 } },
                }),
            ),
        );
    },
};

/* ------------------------------------------------------------------ colour */

export const Color: Story = {
    args: {
        schema: fields(
            required({
                name: 'rgb_color',
                label: 'Colour (RGB)',
                selector: { color_rgb: null },
            }),
            required({
                name: 'color_temp_kelvin',
                label: 'Colour temperature',
                selector: {
                    color_temp: { min_mireds: 153, max_mireds: 500 },
                },
            }),
        ),
        value: { rgb_color: { type: 'value', value: [255, 120, 0] } },
    },
};

/* ------------------------------------------------------ structured / JSONata */

export const Structured: Story = {
    args: {
        schema: fields(
            required({
                name: 'object',
                label: 'Object',
                selector: { object: null },
            }),
            required({
                name: 'target',
                label: 'Target',
                selector: { target: null },
            }),
            required({
                name: 'location',
                label: 'Location',
                selector: { location: null },
            }),
            required({
                name: 'media',
                label: 'Media',
                selector: { media: null },
            }),
            required({ name: 'file', label: 'File', selector: { file: null } }),
        ),
        value: {
            object: { type: 'value', value: { hs_color: [10, 20] } },
        },
    },
};

export const UnknownSelector: Story = {
    args: {
        schema: fields(
            required({
                name: 'mystery',
                label: 'Unknown selector',
                description: 'No fixed-value widget: starts on JSONata.',
                selector: { future_selector: null },
            }),
            required({
                name: 'none',
                label: 'No selector at all',
            }),
        ),
    },
};

/* ------------------------------------------------------------ field states */

export const FieldStates: Story = {
    args: {
        schema: [
            {
                label: 'States',
                description: 'Section note for {domain}.',
                placeholders: { domain: 'light' },
                fields: [
                    {
                        name: 'required_field',
                        label: 'Required',
                        required: true,
                        description: 'Always shown, no checkbox.',
                        selector: { text: null },
                    },
                    {
                        name: 'optional_off',
                        label: 'Optional, unticked',
                        description: 'Not sent while unticked.',
                        selector: { text: null },
                    },
                    {
                        name: 'optional_on',
                        label: 'Optional, ticked',
                        selector: { text: null },
                    },
                    {
                        name: 'placeholders',
                        label: 'Description placeholders',
                        description: 'Turns on {domain} entities. {unknown}',
                        selector: { text: null },
                    },
                    {
                        name: 'out_of_range',
                        label: 'Stored value Home Assistant may reject',
                        selector: { number: { min: 0, max: 10 } },
                    },
                    {
                        name: 'unshowable',
                        label: 'Stored value the widget cannot show',
                        description: 'Kept as stored, with a warning.',
                        selector: { object: null },
                    },
                    {
                        name: 'missing_required',
                        label: 'Required and empty',
                        required: true,
                        selector: { text: null },
                    },
                ],
            },
        ],
        value: {
            optional_on: { type: 'value', value: 'sent' },
            out_of_range: { type: 'value', value: 50 },
            unshowable: { type: 'value', value: 'not: [valid' },
        },
    },
};

export const DynamicSources: Story = {
    args: {
        schema: fields(
            { name: 'fixed', label: 'Fixed', selector: { text: null } },
            { name: 'msg', label: 'msg', selector: { number: null } },
            { name: 'flow', label: 'flow', selector: { boolean: null } },
            { name: 'global', label: 'global', selector: { text: null } },
            { name: 'env', label: 'env', selector: { text: null } },
            { name: 'jsonata', label: 'JSONata', selector: { number: null } },
            {
                name: 'bad_jsonata',
                label: 'Unbalanced JSONata',
                selector: { number: null },
            },
        ),
        value: {
            fixed: { type: 'value', value: 'hello' },
            msg: { type: 'msg', value: 'payload.brightness' },
            flow: { type: 'flow', value: 'is_on' },
            global: { type: 'global', value: 'house.mode' },
            env: { type: 'env', value: 'MQTT_TOPIC' },
            jsonata: { type: 'jsonata', value: 'payload.level * 2' },
            bad_jsonata: { type: 'jsonata', value: 'payload.(level' },
        },
    },
    play: async ({ canvasElement }) => {
        const el = form(canvasElement);
        await ready(el);
        await waitFor(() =>
            expect(
                shadow<HTMLElement>(
                    el,
                    '.problem.expression',
                ).textContent?.trim(),
            ).toBe('Invalid expression'),
        );
    },
};

export const Sections: Story = {
    args: {
        schema: [
            {
                label: 'Basics',
                fields: [
                    required({
                        name: 'message',
                        label: 'Message',
                        selector: { text: null },
                    }),
                ],
            },
            {
                label: 'Advanced (collapsed)',
                collapsed: true,
                fields: [
                    {
                        name: 'delay',
                        label: 'Delay',
                        selector: { duration: null },
                    },
                ],
            },
            {
                label: 'Collapsed with an included field',
                collapsed: true,
                fields: [
                    {
                        name: 'volume',
                        label: 'Volume',
                        selector: { number: { min: 0, max: 1, step: 0.1 } },
                    },
                ],
            },
        ],
        value: { volume: { type: 'value', value: 0.5 } },
    },
};

/* ---------------------------------------------------------------- behaviour */

/** Ticking a number field starts it on its minimum (its default otherwise). */
export const IncludeFillsStartingValue: Story = {
    args: {
        schema: fields(
            {
                name: 'brightness',
                label: 'Brightness',
                selector: { number: { min: 10, max: 255 } },
            },
            {
                name: 'color',
                label: 'Colour',
                selector: { color_rgb: null },
            },
            {
                name: 'transition',
                label: 'Transition',
                default: 5,
                selector: { number: null },
            },
            {
                name: 'delay',
                label: 'Delay',
                selector: { duration: null },
            },
        ),
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        await ready(el);
        await userEvent.click(shadow(el, '#include-brightness'));
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith({
                brightness: { type: 'value', value: 10 },
            }),
        );
        await userEvent.click(shadow(el, '#include-color'));
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    color: { type: 'value', value: [255, 255, 255] },
                }),
            ),
        );
        await userEvent.click(shadow(el, '#include-transition'));
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    transition: { type: 'value', value: 5 },
                }),
            ),
        );
        await userEvent.click(shadow(el, '#include-delay'));
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    delay: { type: 'value', value: { seconds: 0 } },
                }),
            ),
        );
    },
};

/** A number is stored as a number and a boolean as a boolean, never text. */
export const FixedValuesKeepTheirType: Story = {
    args: {
        schema: fields(
            required({
                name: 'level',
                label: 'Level',
                selector: { number: { min: 0, max: 100 } },
            }),
            { name: 'flash', label: 'Flash', selector: { boolean: null } },
        ),
        value: { level: { type: 'value', value: 5 } },
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        await ready(el);
        await userEvent.click(shadow(el, '#include-flash'));
        await waitFor(() => {
            const last = (args.onChange as ReturnType<typeof fn>).mock.lastCall;
            const value = last?.[0] as FieldValue;
            expect(typeof value.level.value).toBe('number');
            expect(value.flash.value).toBe(false);
        });
    },
};

/** Opening a form with stored values never emits a change. */
export const OpeningDoesNotRewrite: Story = {
    args: {
        schema: fields(
            required({ name: 'a', label: 'A', selector: { text: null } }),
            { name: 'b', label: 'B', selector: { number: null } },
        ),
        value: {
            a: { type: 'msg', value: 'payload.a' },
            b: { type: 'value', value: 3 },
        },
    },
    play: async ({ args, canvasElement }) => {
        const el = form(canvasElement);
        await ready(el);
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

/** Going to a source and back gives the fixed value that was typed. */
export const SourceRoundTrip: Story = {
    args: {
        schema: fields(
            required({
                name: 'message',
                label: 'Message',
                selector: { text: null },
            }),
        ),
        value: { message: { type: 'value', value: 'hello' } },
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        await ready(el);
        const source = shadow<SelectLike>(el, 'ha-ws-select');
        await pick(userEvent, source, 'msg');
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith({
                message: expect.objectContaining({ type: 'msg' }),
            }),
        );
        const typed = shadow(el, 'ha-ws-typed-input');
        await pick(
            userEvent,
            shadow<SelectLike>(typed, 'ha-ws-select'),
            'value',
        );
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith({
                message: { type: 'value', value: 'hello' },
            }),
        );
    },
};
