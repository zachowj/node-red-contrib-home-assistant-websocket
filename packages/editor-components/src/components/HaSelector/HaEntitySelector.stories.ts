import './HaEntitySelector.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    entities,
    installFakeHaDataSource,
} from '../../test-helpers/fake-ha-data-source.js';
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

// A static list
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
        await expect(shadow(el, '#control .detail')).toHaveTextContent(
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

export const Freeform: Story = {
    name: 'Any text is a value (freeform)',
    render: () => html`
        <ha-ws-entity-selector
            freeform
            label="Entity pattern"
            value="^light\\."
            .items=${SAMPLE_ENTITIES}
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        await openPicker(userEvent, el);
        await expect(searchInput(el).value).toBe('^light\\.');

        await userEvent.keyboard('door{Enter}');
        await expect(el.value).toBe('door');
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
            shadowAll(el, '.entry .name').map((c) => c.textContent);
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
        // a row has its own picker and its own remove button
        await userEvent.click(shadow(el, '.entry-remove')!);
        await waitFor(() =>
            expect(chips()).toEqual(['sensor.gone', 'Garage Door']),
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
        await expect(shadow(el, '#control .placeholder')).toHaveTextContent(
            'No items available.',
        );
        await expect(el.shadowRoot!.querySelector('.status')).toBeNull();
        // Nothing selected, so there is nothing to copy.
        await expect(
            shadow<HTMLButtonElement>(el, 'button.copy'),
        ).toBeDisabled();
    },
};

/**
 * With a `server-id` and no `items`, the selector reads the registered
 * `HaDataSource` (a fake here) and fills in while open as data arrives. Until
 * then the list is empty, and typed text can still be used.
 */
export const DataSource: Story = {
    name: 'Server data, filling in live',
    loaders: [() => ({ fake: installFakeHaDataSource() })],
    render: () => html`
        <ha-ws-entity-selector
            label="Entity"
            server-id="demo"
            value="light.demo"
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement, userEvent, loaded }) => {
        const fake = loaded.fake as ReturnType<typeof installFakeHaDataSource>;
        const el = selector(canvasElement);
        await expect(el.shadowRoot!.querySelector('.status')).toBeNull();
        await openPicker(userEvent, el);
        await expect(shadow(el, '.empty')).toHaveTextContent(
            'No items available',
        );

        fake.set(
            'demo',
            'entities',
            entities(
                ['switch.demo', 'Demo Switch'],
                ['light.demo', 'Demo Light'],
            ),
        );
        await waitFor(() =>
            expect(offered(el)).toEqual(['light.demo', 'switch.demo']),
        );
        await expect(shadow(el, '#control .name')).toHaveTextContent(
            'Demo Light',
        );
    },
};

// Paths of a few Material Design Icons, as the server resolves them
const CALENDAR =
    'M19,19H5V8H19M16,1V3H8V1H6V3H5C3.89,3 3,3.89 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5C21,3.89 20.1,3 19,3H18V1M17,12H12V17H17V12Z';
const LIGHT =
    'M12,2A7,7 0 0,0 5,9C5,11.38 6.19,13.47 8,14.74V17A1,1 0 0,0 9,18H15A1,1 0 0,0 16,17V14.74C17.81,13.47 19,11.38 19,9A7,7 0 0,0 12,2M9,21A1,1 0 0,0 10,22H14A1,1 0 0,0 15,21V20H9V21Z';
const SOFA =
    'M12.5 7C12.5 5.89 13.39 5 14.5 5H18C19.1 5 20 5.9 20 7V9.16C18.84 9.57 18 10.67 18 11.97V14H12.5V7M6 11.96V14H11.5V7C11.5 5.89 10.61 5 9.5 5H6C4.9 5 4 5.9 4 7V9.15C5.16 9.56 6 10.67 6 11.96M20.66 10.03C19.68 10.19 19 11.12 19 12.12V15H5V12C5 10.9 4.11 10 3 10S1 10.9 1 12V17C1 18.1 1.9 19 3 19V21H5V19H19V21H21V19C22.1 19 23 18.1 23 17V12C23 10.79 21.91 9.82 20.66 10.03Z';

/** Home Assistant's icons: by domain, and one an entity sets itself. */
export const WithIcons: Story = {
    loaders: [
        () => {
            const fake = installFakeHaDataSource();
            const list = entities(
                ['calendar.jason', 'Jason'],
                ['calendar.test', 'test'],
                ['light.kitchen', 'Kitchen'],
                ['light.sofa', 'Sofa Lamp'],
            );
            list['light.sofa'].attributes = {
                friendly_name: 'Sofa Lamp',
                icon: 'mdi:sofa',
            };
            fake.set('demo', 'entities', list);
            fake.set('demo', 'icons', {
                components: {
                    calendar: { _: { default: CALENDAR } },
                    light: { _: { default: LIGHT } },
                },
                entities: {},
                named: { 'mdi:sofa': SOFA },
            });
            return {};
        },
    ],
    render: () => html`
        <ha-ws-entity-selector
            label="Entity"
            server-id="demo"
            value="calendar.jason"
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        const pathOf = (root: Element | null) =>
            root?.querySelector('svg.ha-icon path')?.getAttribute('d');
        await waitFor(() =>
            expect(pathOf(shadow(el, '#control'))).toBe(CALENDAR),
        );
        await openPicker(userEvent, el);
        const option = (id: string) =>
            shadowAll(el, '[role="option"]').find(
                (o) => o.getAttribute('data-value') === id,
            ) ?? null;
        await waitFor(() =>
            expect(pathOf(option('calendar.test'))).toBe(CALENDAR),
        );
        await expect(pathOf(option('light.kitchen'))).toBe(LIGHT);
        await expect(pathOf(option('light.sofa'))).toBe(SOFA);
    },
};

export const NotFound: Story = {
    name: 'Id the server does not have',
    loaders: [
        () => {
            installFakeHaDataSource().set(
                'demo',
                'entities',
                entities(['light.demo', 'Demo Light']),
            );
            return {};
        },
    ],
    render: () => html`
        <ha-ws-entity-selector
            label="Entity"
            server-id="demo"
            value="light.gone"
        ></ha-ws-entity-selector>
    `,
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        await expect(shadow(el, '#control .name')).toHaveTextContent(
            'light.gone',
        );
        await expect(shadow(el, '.not-found')).toHaveTextContent(
            'not found on this server',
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

/** Node-RED's validation marks the field it binds to with `input-error`. */
export const MarkedInvalidByNodeRed: Story = {
    render: () =>
        html`<ha-ws-entity-selector
            class="input-error"
            label="Calendar"
            .items=${SAMPLE_ENTITIES}
        ></ha-ws-entity-selector>`,
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        await el.updateComplete;
        expect(field(el).getAttribute('aria-invalid')).toBe('true');

        let changes = 0;
        el.addEventListener('change', () => changes++);
        await openPicker(userEvent, el);
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(changes).toBe(1));
    },
};

/** Entities that share a name are told apart by their area and device. */
export const SameNames: Story = {
    render: () => {
        const fake = installFakeHaDataSource();
        fake.set(
            'demo',
            'entities',
            entities(
                ['switch.kitchen_tablet', 'Tablet'],
                ['switch.office_tablet', 'Tablet'],
                ['switch.heating', 'Heating'],
            ),
        );
        fake.set('demo', 'areas', [
            { area_id: 'kitchen', name: 'Kitchen' },
            { area_id: 'office', name: 'Office' },
        ]);
        fake.set('demo', 'devices', [
            { id: 'd1', name: 'Wall tablet', area_id: 'kitchen' },
            { id: 'd2', name: 'Desk tablet', area_id: 'office' },
        ]);
        fake.set('demo', 'entityRegistry', [
            { id: 'r1', entity_id: 'switch.kitchen_tablet', device_id: 'd1' },
            { id: 'r2', entity_id: 'switch.office_tablet', device_id: 'd2' },
        ]);
        return html`<ha-ws-entity-selector
            label="Entity"
            server-id="demo"
            value="switch.kitchen_tablet"
            style="max-width: 450px"
        ></ha-ws-entity-selector>`;
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = selector(canvasElement);
        await el.updateComplete;
        await expect(shadow(el, '#control .context')).toHaveTextContent(
            'Kitchen › Wall tablet',
        );
        await openPicker(userEvent, el);
        await waitFor(() =>
            expect(
                shadowAll(el, '[role="option"] .nrwc-label ~ *').map((line) =>
                    line.textContent?.trim(),
                ),
            ).toEqual([
                'switch.heating',
                'Kitchen › Wall tablet · switch.kitchen_tablet',
                'Office › Desk tablet · switch.office_tablet',
            ]),
        );
        await userEvent.keyboard('office');
        await waitFor(() =>
            // the last row uses the typed text
            expect(offered(el)).toEqual(['switch.office_tablet', 'office']),
        );
    },
};

/** An entity on a child device names the parent too, in the parent's area. */
export const OnChildDevice: Story = {
    render: () => {
        const fake = installFakeHaDataSource();
        fake.set('demo', 'entities', entities(['switch.outlet', 'Outlet']));
        fake.set('demo', 'areas', [{ area_id: 'kitchen', name: 'Kitchen' }]);
        fake.set('demo', 'devices', [
            { id: 'strip', name: 'Power strip', area_id: 'kitchen' },
            { id: 'out', name: 'Outlet 1', parent_device_id: 'strip' },
        ]);
        fake.set('demo', 'entityRegistry', [
            { id: 'r1', entity_id: 'switch.outlet', device_id: 'out' },
        ]);
        return html`<ha-ws-entity-selector
            label="Entity"
            server-id="demo"
            value="switch.outlet"
            style="max-width: 450px"
        ></ha-ws-entity-selector>`;
    },
    play: async ({ canvasElement }) => {
        const el = selector(canvasElement);
        await el.updateComplete;
        await expect(shadow(el, '#control .context')).toHaveTextContent(
            'Kitchen › Power strip › Outlet 1',
        );
    },
};
