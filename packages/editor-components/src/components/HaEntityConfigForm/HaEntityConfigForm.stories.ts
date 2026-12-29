import './HaEntityConfigForm.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, retype, shadow, shadowAll } from '../../test-helpers/play.js';
import { entityConfigOptions } from './fields/index.js';
import type {
    EntityConfigEntry,
    HaEntityConfigForm,
} from './HaEntityConfigForm.js';

interface Args {
    entityType: string;
    value: EntityConfigEntry[];
    runtimeValues: Record<string, unknown>;
    serverId: string;
    onChange: (value: EntityConfigEntry[]) => void;
}

const sample: EntityConfigEntry[] = [
    { property: 'name', value: 'Kitchen Temperature' },
    { property: 'device_class', value: 'temperature' },
    { property: 'unit_of_measurement', value: '°C' },
];

// a server whose companion is too old to use an entity ID
installFakeHaDataSource().set('old', 'integrationVersion', '5.1.0');

const meta: Meta<Args> = {
    title: 'Home Assistant/HaEntityConfigForm',
    tags: ['autodocs'],
    component: 'ha-ws-entity-config-form',
    args: {
        entityType: 'binary_sensor',
        value: [],
        runtimeValues: {},
        serverId: '',
        onChange: fn(),
    },
    render: (args) =>
        html`<ha-ws-entity-config-form
            style="max-width: 500px"
            .entityType=${args.entityType}
            .value=${args.value}
            .runtimeValues=${args.runtimeValues}
            server-id=${args.serverId}
            @change=${(e: CustomEvent) => args.onChange(e.detail.value)}
        ></ha-ws-entity-config-form>`,
    // one row per option, and nothing changed by showing them
    play: async ({ canvasElement, args }) => {
        const form = host(
            canvasElement,
            'ha-ws-entity-config-form',
        ) as HaEntityConfigForm;
        await form.updateComplete;
        const ids = entityConfigOptions(args.entityType).map((f) => f.id);
        await expect(
            shadowAll(form, '[data-field]').map((row) => row.dataset.field),
        ).toEqual(ids);
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

export default meta;
type Story = StoryObj<Args>;

export const BinarySensor: Story = {};

export const Button: Story = { args: { entityType: 'button' } };

export const Number: Story = {
    args: { entityType: 'number', value: sample },
};

export const Select: Story = { args: { entityType: 'select' } };

export const Sensor: Story = {
    args: {
        entityType: 'sensor',
        value: [
            ...sample,
            { property: 'last_reset', value: '2026-01-01T00:00:00.000Z' },
        ],
    },
};

export const Switch: Story = { args: { entityType: 'switch' } };

export const Text: Story = { args: { entityType: 'text' } };

export const Time: Story = { args: { entityType: 'time' } };

export const CompanionHintAndRuntimeValues: Story = {
    args: {
        entityType: 'sensor',
        value: [{ property: 'object_id', value: 'kitchen' }],
        serverId: 'old',
        runtimeValues: { name: 'Set by update config', icon: 'mdi:home' },
    },
    play: async ({ canvasElement }) => {
        const form = host(canvasElement, 'ha-ws-entity-config-form');
        await waitFor(() =>
            expect(
                shadow(form, '[data-field="object_id"] ha-ws-alert'),
            ).toHaveTextContent('5.2.0 or newer'),
        );
    },
};

export const InvalidEntityId: Story = {
    args: { entityType: 'switch' },
    play: async ({ canvasElement, args, userEvent }) => {
        const form = host(canvasElement, 'ha-ws-entity-config-form');
        const field = shadow(
            form,
            '[data-field="object_id"] ha-ws-text-field',
        ) as HTMLElement;
        const input = () => shadow(field, 'input') as HTMLInputElement;
        await retype(userEvent, input(), 'Not Valid');
        await waitFor(() =>
            expect(input()).toHaveAttribute('aria-invalid', 'true'),
        );
        await expect(args.onChange).toHaveBeenLastCalledWith(
            expect.arrayContaining([
                { property: 'object_id', value: 'Not Valid' },
            ]),
        );
    },
};
