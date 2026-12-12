import '../ConditionsEditorDemo/ConditionsEditorDemo.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { buttonNamed, host, shadowAll } from '../../test-helpers/play.js';
import type { HaSelectorItem } from '../HaSelector/HaRegistrySelector.js';
import type { HaConditionsEditor } from './HaConditionsEditor.js';
import { BUILTIN_CONDITION_TYPES } from './HaConditionsEditor.js';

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
        label: 'Bedroom Light',
        value: 'light.bedroom',
        description: 'light.bedroom',
    },
    {
        label: 'Front Door Lock',
        value: 'lock.front_door',
        description: 'lock.front_door',
    },
    {
        label: 'Living Room Temperature',
        value: 'sensor.temperature',
        description: 'sensor.temperature',
    },
    {
        label: 'Outdoor Temperature',
        value: 'sensor.outdoor_temperature',
        description: 'sensor.outdoor_temperature',
    },
    {
        label: 'Motion Sensor',
        value: 'binary_sensor.motion',
        description: 'binary_sensor.motion',
    },
    {
        label: 'Door Sensor',
        value: 'binary_sensor.door',
        description: 'binary_sensor.door',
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
    {
        label: 'Smart Plug',
        value: 'switch.smart_plug',
        description: 'switch.smart_plug',
    },
];

// Condition types with entity items pre-populated
const entityType = {
    ...BUILTIN_CONDITION_TYPES.entity,
    fields: (BUILTIN_CONDITION_TYPES.entity.fields ?? []).map((f) =>
        f.type === 'combobox' ? { ...f, items: SAMPLE_ENTITIES } : f,
    ),
};

const defaultConditionTypes = [entityType, BUILTIN_CONDITION_TYPES.context];

// ─── play function helpers ──────────────────────────────────────────────────

function editor(canvasElement: HTMLElement): HaConditionsEditor {
    return host<HaConditionsEditor>(canvasElement, 'ha-ws-conditions-editor');
}

/** A button rendered into one of the editor's overlays (#picker-overlay or #menu-overlay). */
function overlayButton(
    el: HaConditionsEditor,
    overlayId: string,
    text: string,
) {
    const overlay = el.shadowRoot?.querySelector(`#${overlayId}`);
    if (!overlay) throw new Error(`no #${overlayId}`);
    return buttonNamed(overlay.querySelectorAll('button'), text);
}

const rows = (el: HaConditionsEditor) =>
    shadowAll<HTMLElement>(el, '.condition-row');
const groups = (el: HaConditionsEditor) =>
    shadowAll<HTMLElement>(el, '.logical-group');

/** The conditions passed to the most recent conditions-changed event. */
function lastEmitted(spy: unknown) {
    const calls = (spy as ReturnType<typeof fn>).mock.calls;
    if (calls.length === 0)
        throw new Error('conditions-changed was never emitted');
    return calls[calls.length - 1][0];
}

const meta: Meta = {
    title: 'Home Assistant/HaConditionsEditor',
    tags: ['autodocs'],
    render: (args: Record<string, unknown>) => html`
        <ha-ws-conditions-editor
            .conditionTypes=${args.conditionTypes}
            .conditions=${args.conditions}
            @conditions-changed=${(e: CustomEvent) => {
                (
                    args.onConditionsChanged as
                        ((conditions: unknown) => void) | undefined
                )?.(e.detail.conditions);
            }}
        ></ha-ws-conditions-editor>
    `,
    argTypes: {
        conditionTypes: { control: 'object' },
        conditions: { control: 'object' },
    },
};

export default meta;
type Story = StoryObj;

export const Empty: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        conditions: { condition: 'and', conditions: [] },
        onConditionsChanged: fn(),
    },
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = editor(canvasElement);

        await step('starts with an empty root group', async () => {
            await expect(shadowAll(el, '.empty-state')).toHaveLength(1);
            await expect(rows(el)).toHaveLength(0);
        });

        await step(
            '+ Add Condition opens the type picker and adds the chosen type',
            async () => {
                await userEvent.click(
                    buttonNamed(shadowAll(el, 'button'), '+ Add Condition'),
                );
                const entity = await waitFor(() =>
                    overlayButton(el, 'picker-overlay', 'Entity State'),
                );
                await userEvent.click(entity);

                await waitFor(() => expect(rows(el)).toHaveLength(1));
                await expect(
                    rows(el)[0].querySelector('.condition-type-label'),
                ).toHaveTextContent('Entity State');
                const emitted = lastEmitted(args.onConditionsChanged);
                await expect(emitted).toMatchObject({
                    condition: 'and',
                    conditions: [{ condition: 'entity', logic: 'is' }],
                });
                // Internal ids are stripped before emitting.
                await expect(emitted.conditions[0]).not.toHaveProperty('id');
            },
        );

        await step('+ Add Group appends an empty AND group', async () => {
            const rootActions = shadowAll<HTMLButtonElement>(
                el,
                '.logical-group > .actions button',
            );
            await userEvent.click(buttonNamed(rootActions, '+ Add Group'));

            await waitFor(() => expect(groups(el)).toHaveLength(2));
            await expect(
                lastEmitted(args.onConditionsChanged).conditions[1],
            ).toEqual({
                condition: 'and',
                conditions: [],
            });
        });

        await step('the root operator can be switched to OR', async () => {
            const rootSelect = shadowAll<HTMLSelectElement>(
                el,
                '.logical-group-header select',
            )[0];
            await userEvent.selectOptions(rootSelect, 'or');

            await waitFor(() =>
                expect(lastEmitted(args.onConditionsChanged)).toMatchObject({
                    condition: 'or',
                }),
            );
            await expect(el.getConditions()).toMatchObject({ condition: 'or' });
        });
    },
};

export const SingleCondition: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        onConditionsChanged: fn(),
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'entity',
                    entity: 'light.living_room',
                    property: 'state',
                    logic: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
            ],
        },
    },
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = editor(canvasElement);
        const menuButton = (row: HTMLElement) => {
            const button = row.querySelector<HTMLButtonElement>('.menu-button');
            if (!button) throw new Error('condition row has no menu button');
            return button;
        };

        await step(
            'Duplicate copies the condition below the original',
            async () => {
                await expect(rows(el)).toHaveLength(1);
                await userEvent.click(menuButton(rows(el)[0]));
                await userEvent.click(
                    await waitFor(() =>
                        overlayButton(el, 'menu-overlay', 'Duplicate'),
                    ),
                );

                await waitFor(() => expect(rows(el)).toHaveLength(2));
                const [original, copy] = lastEmitted(
                    args.onConditionsChanged,
                ).conditions;
                await expect(copy).toEqual(original);
            },
        );

        await step('Delete removes the condition', async () => {
            await userEvent.click(menuButton(rows(el)[1]));
            await userEvent.click(
                await waitFor(() =>
                    overlayButton(el, 'menu-overlay', 'Delete'),
                ),
            );

            await waitFor(() => expect(rows(el)).toHaveLength(1));
            await expect(
                lastEmitted(args.onConditionsChanged).conditions,
            ).toHaveLength(1);
        });
    },
};

export const MultipleConditions: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'entity',
                    entity: 'light.living_room',
                    property: 'state',
                    logic: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
                {
                    condition: 'context',
                    property: 'payload.topic',
                    propertyType: 'msg',
                    logic: 'is',
                    values: [{ value: 'lights', valueType: 'str' }],
                },
                {
                    condition: 'entity',
                    entity: 'sensor.temperature',
                    property: 'last_changed',
                    logic: 'gt',
                    values: [{ value: '0', valueType: 'num' }],
                },
            ],
        },
    },
};

export const BetweenOperator: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'entity',
                    entity: 'sensor.temperature',
                    property: 'state',
                    logic: 'between',
                    values: [
                        { value: '10', valueType: 'num' },
                        { value: '50', valueType: 'num' },
                    ],
                },
            ],
        },
    },
};

export const NestedGroups: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'entity',
                    entity: 'light.living_room',
                    property: 'state',
                    logic: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
                {
                    condition: 'or',
                    conditions: [
                        {
                            condition: 'context',
                            property: 'payload.room',
                            propertyType: 'msg',
                            logic: 'is',
                            values: [
                                { value: 'living_room', valueType: 'str' },
                            ],
                        },
                        {
                            condition: 'context',
                            property: 'payload.room',
                            propertyType: 'msg',
                            logic: 'is',
                            values: [{ value: 'bedroom', valueType: 'str' }],
                        },
                    ],
                },
            ],
        },
    },
};

export const NotOperator: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'not',
                    conditions: [
                        {
                            condition: 'entity',
                            entity: 'light.living_room',
                            property: 'state',
                            logic: 'is',
                            values: [
                                { value: 'unavailable', valueType: 'str' },
                            ],
                        },
                    ],
                },
                {
                    condition: 'context',
                    property: 'payload',
                    propertyType: 'msg',
                    logic: 'is_not',
                    values: [{ value: '', valueType: 'str' }],
                },
            ],
        },
    },
};

export const PasteScroll: Story = {
    render: () => html`
        <ha-ws-conditions-editor
            .conditionTypes=${defaultConditionTypes}
            .conditions=${{
                condition: 'and',
                conditions: new Array(25).fill(0).map((_, i) => ({
                    id: `c-${i}`,
                    condition: 'entity',
                    entity: `light.entity_${i}`,
                    property: 'state',
                    logic: 'is',
                    values: [{ value: `${i}`, valueType: 'str' }],
                })),
            }}
        ></ha-ws-conditions-editor>
    `,
};

export const FullDemo: Story = {
    parameters: { layout: 'fullscreen' },
    render: () =>
        html`<ha-ws-conditions-editor-demo></ha-ws-conditions-editor-demo>`,
};
