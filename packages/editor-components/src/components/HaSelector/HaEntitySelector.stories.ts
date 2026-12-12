import './HaEntitySelector.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    host,
    shadow,
    shadowAll,
    type UserEvent,
} from '../../test-helpers/play.js';
import type { HaEntitySelector } from './HaEntitySelector.js';
import type { HaSelectorItem } from './HaRegistrySelector.js';

function selector(canvasElement: HTMLElement): HaEntitySelector {
    return host<HaEntitySelector>(canvasElement, 'ha-ws-entity-selector');
}

const field = (el: HaEntitySelector) =>
    shadow<HTMLButtonElement>(el, '#control');
const searchInput = (el: HaEntitySelector) =>
    shadow<HTMLInputElement>(el, '.search input');
/** The entity ids offered in the open picker. */
const offered = (el: HaEntitySelector) =>
    shadowAll(el, '[role="option"]').map((o) => o.getAttribute('data-value'));

async function openPicker(userEvent: UserEvent, el: HaEntitySelector) {
    await userEvent.click(field(el));
    await waitFor(() =>
        expect(el.shadowRoot?.activeElement).toBe(searchInput(el)),
    );
}

// Sample entities matching the HaEntityState shape
const SAMPLE_ENTITIES: HaSelectorItem[] = [
    {
        label: 'Living Room Light',
        value: 'light.living_room',
        description: 'light.living_room',
    },
    {
        label: 'Kitchen Light',
        value: 'light.kitchen',
        description: 'light.kitchen',
    },
    {
        label: 'Front Door Lock',
        value: 'lock.front_door',
        description: 'lock.front_door',
    },
    {
        label: 'Living Room Temperature',
        value: 'sensor.living_room_temperature',
        description: 'sensor.living_room_temperature',
    },
    {
        label: 'Motion Sensor',
        value: 'binary_sensor.motion',
        description: 'binary_sensor.motion',
    },
    {
        label: 'Thermostat',
        value: 'climate.thermostat',
        description: 'climate.thermostat',
    },
    {
        label: 'Media Player',
        value: 'media_player.living_room',
        description: 'media_player.living_room',
    },
    {
        label: 'Garage Door',
        value: 'cover.garage',
        description: 'cover.garage',
    },
];

const meta: Meta = {
    title: 'Home Assistant/HaEntitySelector',
    tags: ['autodocs'],
    component: 'ha-ws-entity-selector',
    render: (args: Record<string, unknown>) => html`
        <ha-ws-entity-selector
            .items=${args.items as HaSelectorItem[]}
            .value=${(args.value as string) ?? ''}
            .label=${(args.label as string) ?? ''}
            .placeholder=${(args.placeholder as string) ?? ''}
            .domain=${(args.domain as string) ?? ''}
            ?disabled=${args.disabled}
            @value-changed=${(e: CustomEvent<{ value: string }>) =>
                (
                    args.onValueChanged as ((value: string) => void) | undefined
                )?.(e.detail.value)}
        ></ha-ws-entity-selector>
    `,
    args: {
        onValueChanged: fn(),
        items: SAMPLE_ENTITIES,
        label: 'Entity',
        value: '',
        placeholder: '',
        disabled: false,
        domain: '',
    },
    argTypes: {
        value: { control: 'text' },
        label: { control: 'text' },
        placeholder: { control: 'text' },
        domain: {
            control: 'text',
            description: 'Space-separated domain filter, e.g. "light switch"',
        },
        disabled: { control: 'boolean' },
        items: { control: 'object' },
    },
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
    name: 'Direct items injection',
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = selector(canvasElement);

        await step('offers every injected item, sorted as given', async () => {
            await openPicker(userEvent, el);
            await waitFor(() =>
                expect(offered(el)).toEqual(
                    SAMPLE_ENTITIES.map((i) => i.value),
                ),
            );
            await expect(shadow(el, 'label')).toHaveTextContent('Entity');
        });

        await step('typing filters by label or entity id', async () => {
            await userEvent.keyboard('kit');
            await waitFor(() =>
                expect(offered(el)).toEqual(['light.kitchen', 'kit']),
            );
        });

        await step('Enter picks the match and fires once', async () => {
            await userEvent.keyboard('{Enter}');
            await waitFor(() => expect(el.value).toBe('light.kitchen'));
            await expect(args.onValueChanged).toHaveBeenCalledExactlyOnceWith(
                'light.kitchen',
            );
            await expect(
                shadow<HTMLButtonElement>(el, 'button.copy'),
            ).toBeEnabled();
        });

        await step(
            'a multi-word search needs every word to match',
            async () => {
                await openPicker(userEvent, el);
                await userEvent.keyboard('living temp');
                await waitFor(() =>
                    expect(offered(el)).toEqual([
                        'sensor.living_room_temperature',
                        'living temp',
                    ]),
                );
                await userEvent.keyboard('{Escape}');
            },
        );
    },
};

export const WithPreselectedValue: Story = {
    name: 'Pre-selected value',
    args: {
        value: 'light.living_room',
    },
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        await expect(shadow(el, '#control .name')).toHaveTextContent(
            'Living Room Light',
        );
        await expect(shadow(el, '#control .id')).toHaveTextContent(
            'light.living_room',
        );
    },
};

export const RowStates: Story = {
    name: 'Helper, error and required',
    render: () => html`
        <ha-ws-entity-selector
            label="Entity"
            helper="The entity to watch"
            error="Pick an entity"
            required
            .items=${SAMPLE_ENTITIES}
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        await expect(field(el)).toHaveAttribute('aria-invalid', 'true');
        await expect(shadow(el, '#error')).toHaveTextContent('Pick an entity');
    },
};

export const Stacked: Story = {
    name: 'Label above (narrow places)',
    render: () => html`
        <ha-ws-entity-selector
            stacked
            label="Entity"
            .items=${SAMPLE_ENTITIES}
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        const label = shadow(el, 'label').getBoundingClientRect();
        await expect(
            field(el).getBoundingClientRect().top,
        ).toBeGreaterThanOrEqual(label.bottom);
    },
};

export const Multiple: Story = {
    name: 'Multi-select',
    render: () => html`
        <ha-ws-entity-selector
            label="Entities"
            multiple
            .items=${SAMPLE_ENTITIES}
            .value=${['light.kitchen', 'sensor.gone']}
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        const chips = () =>
            shadowAll(el, '.chip-label').map((c) => c.textContent);
        await expect(chips()).toEqual(['Kitchen Light', 'sensor.gone']);
        await openPicker(userEvent, el);
        const option = await waitFor(() =>
            shadow<HTMLElement>(el, '[data-value="cover.garage"]'),
        );
        await userEvent.click(option);
        await waitFor(() =>
            expect(chips()).toEqual([
                'Kitchen Light',
                'sensor.gone',
                'Garage Door',
            ]),
        );
    },
};

export const DomainFiltered: Story = {
    name: 'Domain filtered (light)',
    render: () => html`
        <ha-ws-entity-selector
            label="Light entity"
            domain="light"
            .items=${SAMPLE_ENTITIES}
            @value-changed=${(e: CustomEvent<{ value: string }>) =>
                console.warn('value-changed', e.detail)}
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        await openPicker(userEvent, el);
        await waitFor(() =>
            expect(offered(el)).toEqual(['light.living_room', 'light.kitchen']),
        );

        // Changing the domain later re-filters; several domains are space-separated.
        el.domain = 'lock cover';
        await waitFor(() =>
            expect(offered(el)).toEqual(['lock.front_door', 'cover.garage']),
        );
    },
};

export const Disabled: Story = {
    args: {
        label: 'Entity (disabled)',
        value: 'sensor.living_room_temperature',
        disabled: true,
    },
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        await expect(el).toHaveAttribute('disabled');
        await expect(field(el)).toBeDisabled();
        await expect(field(el)).toHaveTextContent('Living Room Temperature');
    },
};

export const NoLabel: Story = {
    args: {
        label: '',
        placeholder: 'Pick an entity…',
    },
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        await expect(field(el)).toHaveTextContent('Pick an entity…');
        await expect(field(el)).toHaveAttribute(
            'aria-label',
            'Pick an entity…',
        );
    },
};

export const EmptyState: Story = {
    name: 'No items (empty state)',
    args: {
        items: [],
        label: 'Entity',
    },
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        await expect(shadow(el, '.status')).toHaveTextContent(
            'No items available.',
        );
        // Nothing selected, so there is nothing to copy.
        await expect(
            shadow<HTMLButtonElement>(el, 'button.copy'),
        ).toBeDisabled();
    },
};

/**
 * Demonstrates the globalVar data source.
 * The story populates window.__haEntities before rendering the component.
 */
export const GlobalVar: Story = {
    name: 'Global variable data source',
    render: () => {
        // Simulate a websocket-populated global
        (window as unknown as Record<string, unknown>).__haEntities = [
            {
                entity_id: 'light.demo',
                state: 'on',
                attributes: { friendly_name: 'Demo Light' },
            },
            {
                entity_id: 'switch.demo',
                state: 'off',
                attributes: { friendly_name: 'Demo Switch' },
            },
        ];

        return html`
            <ha-ws-entity-selector
                global-var="__haEntities"
                label="Entity (from global var)"
                @value-changed=${(e: CustomEvent<{ value: string }>) =>
                    console.warn('value-changed', e.detail)}
            ></ha-ws-entity-selector>
        `;
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        await openPicker(userEvent, el);
        // Raw HA states become items labelled by friendly_name, sorted by label.
        await waitFor(() =>
            expect(
                shadowAll(el, '.nrwc-label').map((o) => o.textContent),
            ).toEqual(['Demo Light', 'Demo Switch']),
        );
    },
};

/**
 * Shows programmatic live update via ha-registry-updated event. Pushed data replaces
 * items loaded from a global variable or API URL; items injected with `.items` take
 * priority and are not replaced.
 */
export const LiveUpdate: Story = {
    name: 'Live update via ha-registry-updated event',
    render: () => {
        (window as unknown as Record<string, unknown>).__haLiveEntities = [
            {
                entity_id: 'light.kitchen',
                state: 'on',
                attributes: { friendly_name: 'Kitchen Light' },
            },
            {
                entity_id: 'lock.front_door',
                state: 'locked',
                attributes: { friendly_name: 'Front Door' },
            },
            {
                entity_id: 'cover.garage',
                state: 'closed',
                attributes: { friendly_name: 'Garage Door' },
            },
        ];

        return html`
            <ha-ws-entity-selector
                id="live-selector"
                label="Entity (push updates below)"
                global-var="__haLiveEntities"
                @value-changed=${(e: CustomEvent<{ value: string }>) =>
                    console.warn('value-changed', e.detail)}
            ></ha-ws-entity-selector>
            <br />
            <button
                @click=${() => {
                    document.dispatchEvent(
                        new CustomEvent('ha-registry-updated', {
                            detail: {
                                type: 'entity',
                                data: [
                                    {
                                        entity_id: 'light.new_entity',
                                        state: 'on',
                                        attributes: {
                                            friendly_name: 'New Light',
                                        },
                                    },
                                    {
                                        entity_id: 'switch.new_switch',
                                        state: 'off',
                                        attributes: {
                                            friendly_name: 'New Switch',
                                        },
                                    },
                                ],
                            },
                        }),
                    );
                }}
            >
                Push update (2 new entities)
            </button>
        `;
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        await openPicker(userEvent, el);
        await waitFor(() => expect(offered(el)).toHaveLength(3));
        await userEvent.keyboard('{Escape}');
        const push = canvasElement.querySelector<HTMLButtonElement>('button');
        if (!push) throw new Error('no push button');
        await userEvent.click(push);
        await openPicker(userEvent, el);
        await waitFor(() =>
            expect(offered(el)).toEqual([
                'light.new_entity',
                'switch.new_switch',
            ]),
        );
    },
};

/**
 * Shows the ha-ws-entity-selector embedded inside a ha-ws-conditions-editor entity combobox field
 * to illustrate real-world use.
 */
export const InsideConditionsEditor: Story = {
    name: 'Standalone — no outer wrapper',
    render: () => html`
        <div
            style="max-width: 400px; padding: 16px; background: #f7f7f7; border-radius: 4px;"
        >
            <ha-ws-entity-selector
                label="Target entity"
                .items=${SAMPLE_ENTITIES}
                @value-changed=${(e: CustomEvent<{ value: string }>) => {
                    const el = e.currentTarget as HaEntitySelector;
                    console.warn('selected:', el.value);
                }}
            ></ha-ws-entity-selector>
        </div>
    `,
};
