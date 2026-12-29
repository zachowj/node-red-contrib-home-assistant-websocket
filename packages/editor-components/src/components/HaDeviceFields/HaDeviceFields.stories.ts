import './HaDeviceFields.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { deviceFieldLabels } from '../../test-helpers/device-fields.js';
import {
    host,
    pick,
    retype,
    type SelectLike,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import type {
    DeviceCapability,
    DeviceField,
    HaDeviceFields,
} from './HaDeviceFields.js';

interface Args {
    fields: DeviceField[];
    value: DeviceCapability[];
    typed?: boolean;
    onChange: (value: DeviceCapability[]) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaDeviceFields',
    tags: ['autodocs'],
    component: 'ha-ws-device-fields',
    args: { fields: [], value: [], onChange: fn() },
    render: (args) =>
        html`<ha-ws-device-fields
            style="max-width: 500px"
            .labels=${deviceFieldLabels}
            .fields=${args.fields}
            .value=${args.value}
            .typed=${args.typed ?? false}
            @change=${(e: CustomEvent) => args.onChange(e.detail.value)}
        ></ha-ws-device-fields>`,
    // one row per field, and nothing changed by showing them
    play: async ({ canvasElement, args }) => {
        const el = host(canvasElement, 'ha-ws-device-fields') as HaDeviceFields;
        await el.updateComplete;
        await expect(
            shadowAll(el, '[data-field]').map((row) => row.dataset.field),
        ).toEqual(args.fields.map((f) => f.name));
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

export default meta;
type Story = StoryObj<Args>;

export const Empty: Story = {};

export const Legacy: Story = {
    args: {
        fields: [
            { name: 'flag', type: 'boolean' },
            { name: 'above', type: 'float', description: { suffix: '°C' } },
            {
                name: 'brightness_pct',
                type: 'integer',
                optional: true,
                valueMin: 0,
                valueMax: 100,
            },
            { name: 'for', type: 'positive_time_period_dict' },
            {
                name: 'mode',
                type: 'select',
                options: [
                    ['a', 'Alpha'],
                    ['b', 'Beta'],
                ],
            },
            { name: 'note', type: 'string' },
        ],
        value: [
            {
                name: 'for',
                type: 'positive_time_period_dict',
                value: 5,
                unit: 'minutes',
            },
        ],
    },
};

export const Selectors: Story = {
    args: {
        fields: [
            {
                name: 'level',
                selector: {
                    number: { min: 0, max: 100, unit_of_measurement: '%' },
                },
            },
            { name: 'hold', selector: { duration: {} } },
            {
                name: 'destination',
                selector: {
                    select: {
                        options: ['1/1/1', '1/1/2'],
                        multiple: true,
                        custom_value: true,
                    },
                },
            },
            {
                name: 'custom_mode',
                selector: {
                    select: { options: ['fast'], custom_value: true },
                },
            },
            { name: 'long_text', selector: { text: { multiline: true } } },
        ],
    },
};

export const Unsupported: Story = {
    args: { fields: [{ name: 'area_id', selector: { area: {} } }] },
};

export const Edited: Story = {
    args: { fields: [{ name: 'note', type: 'string' }] },
    play: async ({ canvasElement, args, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-device-fields') as HaDeviceFields;
        await el.updateComplete;
        const row = shadow(el, 'ha-ws-text-field');
        await retype(userEvent, shadow<HTMLInputElement>(row, 'input'), 'on');
        await expect(args.onChange).toHaveBeenLastCalledWith([
            { name: 'note', type: 'string', value: 'on' },
        ]);
    },
};

// a stored value outside the limits, defaults, and typing past a minimum
export const IntegerLimitsAndDefaults: Story = {
    args: {
        fields: [
            { name: 'kept', type: 'integer', valueMin: 10, valueMax: 100 },
            {
                name: 'level',
                type: 'integer',
                optional: false,
                valueMin: 10,
                valueMax: 100,
                default: 40,
            },
            {
                name: 'for',
                type: 'positive_time_period_dict',
                default: { minutes: 1, seconds: 30 },
            },
        ],
        value: [{ name: 'kept', type: 'integer', value: 500 }],
    },
    play: async ({ canvasElement, args, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-device-fields') as HaDeviceFields;
        await el.updateComplete;
        const amount = () =>
            shadow<HTMLInputElement>(el, '[data-field="level"] input.amount');
        const kept = { name: 'kept', type: 'integer', value: 500 };
        const period = {
            name: 'for',
            type: 'positive_time_period_dict',
            value: 90,
            unit: 'seconds',
        };
        const level = (value: number) => ({
            name: 'level',
            type: 'integer',
            value,
        });
        await expect(el.value).toEqual([kept, level(40), period]);
        await expect(args.onChange).not.toHaveBeenCalled();

        await retype(userEvent, amount(), '15');
        await expect(amount().value).toBe('15');
        await expect(args.onChange).toHaveBeenLastCalledWith([
            kept,
            level(15),
            period,
        ]);

        await retype(userEvent, amount(), '5');
        // the simulated user doesn't leave a box in a shadow root
        amount().dispatchEvent(new Event('change'));
        await expect(amount().value).toBe('10');
        await expect(args.onChange).toHaveBeenLastCalledWith([
            kept,
            level(10),
            period,
        ]);
    },
};

// with `typed`, a button beside each fixed value picks another source
export const Typed: Story = {
    args: {
        typed: true,
        fields: [
            { name: 'level', type: 'float' },
            { name: 'count', type: 'integer', optional: true },
            { name: 'note', type: 'string' },
        ],
    },
    play: async ({ canvasElement, args, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-device-fields') as HaDeviceFields;
        await el.updateComplete;
        await expect(shadowAll(el, 'ha-ws-select.source')).toHaveLength(3);

        await pick(
            userEvent,
            shadow<SelectLike>(el, '[data-field="note"] ha-ws-select.source'),
            'msg',
        );
        await waitFor(() =>
            expect(shadowAll(el, 'ha-ws-typed-input')).toHaveLength(1),
        );
        await expect(args.onChange).toHaveBeenLastCalledWith([
            { name: 'note', type: 'string', value: '', valueType: 'msg' },
        ]);
    },
};

export const TypedStoredSources: Story = {
    args: {
        typed: true,
        fields: [
            { name: 'level', type: 'float' },
            { name: 'note', type: 'string' },
        ],
        value: [
            {
                name: 'level',
                type: 'float',
                value: 'payload.level',
                valueType: 'msg',
            },
            {
                name: 'note',
                type: 'string',
                value: '$now()',
                valueType: 'jsonata',
            },
        ],
    },
    play: async ({ canvasElement, args }) => {
        const el = host(canvasElement, 'ha-ws-device-fields') as HaDeviceFields;
        await el.updateComplete;
        await expect(shadowAll(el, 'ha-ws-typed-input')).toHaveLength(2);
        await expect(el.value).toEqual(args.value);
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

// a boolean, a select and a duration take a source too
export const TypedOtherKinds: Story = {
    args: {
        typed: true,
        fields: [
            { name: 'flag', selector: { boolean: {} } },
            { name: 'mode', selector: { select: { options: ['a', 'b'] } } },
            { name: 'hold', selector: { duration: {} } },
        ],
        value: [
            {
                name: 'hold',
                type: 'duration',
                value: 'payload.hold',
                valueType: 'msg',
            },
        ],
    },
    play: async ({ canvasElement, args }) => {
        const el = host(canvasElement, 'ha-ws-device-fields') as HaDeviceFields;
        await el.updateComplete;
        await expect(shadowAll(el, 'ha-ws-select.source')).toHaveLength(2);
        await expect(shadowAll(el, 'ha-ws-typed-input')).toHaveLength(1);
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};
