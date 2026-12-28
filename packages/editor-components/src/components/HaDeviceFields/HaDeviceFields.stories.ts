import './HaDeviceFields.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { deviceFieldLabels } from '../../test-helpers/device-fields.js';
import { host, retype, shadow, shadowAll } from '../../test-helpers/play.js';
import type {
    DeviceCapability,
    DeviceField,
    HaDeviceFields,
} from './HaDeviceFields.js';

interface Args {
    fields: DeviceField[];
    value: DeviceCapability[];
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
