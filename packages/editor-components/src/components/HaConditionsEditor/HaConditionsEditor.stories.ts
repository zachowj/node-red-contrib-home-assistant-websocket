import '../ConditionsEditorDemo/ConditionsEditorDemo.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    entities,
    installFakeHaDataSource,
} from '../../test-helpers/fake-ha-data-source.js';
import {
    buttonNamed,
    host,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import {
    type ConditionType,
    GET_ENTITIES_VALUE_TYPES,
    getEntitiesConditionTypes,
} from '../../utils/condition-types.js';
import type { HaConditionsEditor } from './HaConditionsEditor.js';

const source = installFakeHaDataSource();
source.set(
    'server',
    'entities',
    entities(
        ['light.living_room', 'Living Room Light'],
        ['light.kitchen', 'Kitchen Light'],
        ['lock.front_door', 'Front Door Lock'],
        ['sensor.temperature', 'Living Room Temperature'],
        ['binary_sensor.motion', 'Motion Sensor'],
    ),
);
source.setProperties('server', [
    'state',
    'attributes.brightness',
    'attributes.friendly_name',
    'last_changed',
]);
source.setProperties(
    'server',
    ['state', 'attributes.brightness'],
    'light.living_room',
);
source.setProperties('server', ['state', 'last_changed'], 'lock.front_door');

const defaultConditionTypes = ['entity', 'context', 'jsonata'];

/** A type of a node's own, as events-state registers one. */
const triggerType: ConditionType = {
    value: 'trigger_entity',
    label: 'Triggering entity',
    fields: [
        {
            type: 'select',
            key: 'state',
            label: 'State',
            options: [
                { value: 'new', label: 'new' },
                { value: 'old', label: 'old' },
            ],
            default: 'new',
        },
        { type: 'property', label: 'Property', default: 'state' },
        { type: 'comparison', cast: true },
    ],
};

// ─── play function helpers ──────────────────────────────────────────────────

function editor(canvasElement: HTMLElement): HaConditionsEditor {
    return host<HaConditionsEditor>(canvasElement, 'ha-ws-conditions-editor');
}

/** An item of the editor's open menu. */
function menuItem(el: HaConditionsEditor, text: string): HTMLButtonElement {
    const menu = shadow(el, 'ha-ws-menu');
    return buttonNamed(shadowAll(menu, '[role="menuitem"]'), text);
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
            server-id="server"
            .conditionTypes=${args.conditionTypes}
            .valueTypes=${args.valueTypes ?? ['str', 'num', 'bool', 'flow']}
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

        await step('starts with only the Add Condition button', async () => {
            await expect(shadowAll(el, '.logical-group-header')).toHaveLength(
                0,
            );
            await expect(rows(el)).toHaveLength(0);
        });

        await step(
            '+ Add Condition opens the type picker and adds the chosen type',
            async () => {
                await userEvent.click(
                    buttonNamed(shadowAll(el, 'button'), '+ Add Condition'),
                );
                const entity = await waitFor(() =>
                    menuItem(el, 'Entity State'),
                );
                await userEvent.click(entity);

                await waitFor(() => expect(rows(el)).toHaveLength(1));
                await expect(
                    rows(el)[0].querySelector('.condition-type-label'),
                ).toHaveTextContent('Entity State');
                const emitted = lastEmitted(args.onConditionsChanged);
                await expect(emitted).toMatchObject({
                    condition: 'and',
                    conditions: [{ condition: 'entity', operator: 'is' }],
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
                    operator: 'is',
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
                    await waitFor(() => menuItem(el, 'Duplicate')),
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
            await userEvent.click(await waitFor(() => menuItem(el, 'Delete')));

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
                    operator: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
                {
                    condition: 'context',
                    property: 'payload.topic',
                    propertyType: 'flow',
                    operator: 'is',
                    values: [{ value: 'lights', valueType: 'str' }],
                },
                {
                    condition: 'entity',
                    entity: 'sensor.temperature',
                    property: 'last_changed',
                    operator: 'gt',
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
                    operator: 'between',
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
                    operator: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
                {
                    condition: 'or',
                    conditions: [
                        {
                            condition: 'context',
                            property: 'payload.room',
                            propertyType: 'flow',
                            operator: 'is',
                            values: [
                                { value: 'living_room', valueType: 'str' },
                            ],
                        },
                        {
                            condition: 'context',
                            property: 'payload.room',
                            propertyType: 'flow',
                            operator: 'is',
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
                            operator: 'is',
                            values: [
                                { value: 'unavailable', valueType: 'str' },
                            ],
                        },
                    ],
                },
                {
                    condition: 'context',
                    property: 'payload',
                    propertyType: 'flow',
                    operator: 'is_not',
                    values: [{ value: '', valueType: 'str' }],
                },
            ],
        },
    },
};

const leaf = (canvasElement: HTMLElement, index = 0) =>
    rows(editor(canvasElement))[index];

const select = (row: HTMLElement, name: string) => {
    const label = [...row.querySelectorAll('label')].find(
        (l) => l.textContent?.trim() === name,
    );
    const found = row.querySelector<HTMLSelectElement>(
        `[id="${label?.htmlFor}"]`,
    );
    if (!found) throw new Error(`no select labelled ${name}`);
    return found;
};

export const RegisteredType: Story = {
    args: {
        conditionTypes: [triggerType, 'entity', 'context', 'jsonata'],
        onConditionsChanged: fn(),
        conditions: { condition: 'and', conditions: [] },
    },
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = editor(canvasElement);

        await step('adds a leaf of the registered type', async () => {
            await userEvent.click(
                buttonNamed(shadowAll(el, 'button'), '+ Add Condition'),
            );
            await userEvent.click(
                await waitFor(() => menuItem(el, 'Triggering entity')),
            );

            await waitFor(() => expect(rows(el)).toHaveLength(1));
            await expect(
                lastEmitted(args.onConditionsChanged).conditions[0],
            ).toEqual({
                condition: 'trigger_entity',
                state: 'new',
                property: 'state',
                operator: 'is',
                values: [{ value: '', valueType: 'str' }],
            });
        });

        await step('its own select is stored under its key', async () => {
            await userEvent.selectOptions(
                select(leaf(canvasElement), 'State'),
                'old',
            );

            await waitFor(() =>
                expect(
                    lastEmitted(args.onConditionsChanged).conditions[0],
                ).toHaveProperty('state', 'old'),
            );
        });

        await step('a cast is added from the menu and stored', async () => {
            await userEvent.click(
                leaf(canvasElement).querySelector<HTMLElement>('.menu-button')!,
            );
            await userEvent.click(
                await waitFor(() => menuItem(el, 'Add cast')),
            );
            await waitFor(() =>
                expect(select(leaf(canvasElement), 'Cast')).toBeTruthy(),
            );
            await userEvent.selectOptions(
                select(leaf(canvasElement), 'Cast'),
                'number',
            );

            await waitFor(() =>
                expect(
                    lastEmitted(args.onConditionsChanged).conditions[0],
                ).toHaveProperty('cast', 'number'),
            );
        });

        await step('is true takes no value', async () => {
            await userEvent.selectOptions(
                select(leaf(canvasElement), 'Operator'),
                'is_true',
            );

            await waitFor(() =>
                expect(
                    leaf(canvasElement).querySelector('.value-row'),
                ).toBeNull(),
            );
            await expect(
                lastEmitted(args.onConditionsChanged).conditions[0],
            ).toHaveProperty('values', []);
        });
    },
};

/** The one entity the node reads, whose properties alone are suggested. */
const nodeEntityType: ConditionType = {
    value: 'trigger_entity',
    label: 'Node entity',
    fields: [
        { type: 'property', label: 'Property', default: 'state' },
        { type: 'comparison', cast: true },
    ],
};

export const NodeEntity: Story = {
    render: () => html`
        <ha-ws-conditions-editor
            server-id="server"
            node-entity-id="light.living_room"
            .conditionTypes=${[nodeEntityType, 'entity']}
            .conditions=${{
                condition: 'and',
                conditions: [
                    {
                        condition: 'trigger_entity',
                        property: '',
                        operator: 'is',
                        values: [{ value: 'on', valueType: 'str' }],
                    },
                ],
            }}
        ></ha-ws-conditions-editor>
    `,
    play: async ({ canvasElement, userEvent, step }) => {
        const el = editor(canvasElement);
        const combobox = shadow(
            shadow(el, 'ha-ws-property-combobox'),
            'ha-ws-combobox',
        );
        const input = shadow<HTMLInputElement>(combobox, 'input');
        const offered = () =>
            shadowAll(combobox, '[role="option"]').map((option) =>
                option.textContent?.trim(),
            );

        await step("suggests the node entity's properties", async () => {
            input.focus();
            await userEvent.keyboard('{ArrowDown}');

            await waitFor(() =>
                expect(offered()).toEqual(['state', 'attributes.brightness']),
            );
        });

        await step('follows another node entity', async () => {
            el.nodeEntityId = 'lock.front_door';

            await waitFor(() =>
                expect(offered()).toEqual(['state', 'last_changed']),
            );
        });
    },
};

/** Get entities' types: the entity being tested and the registry ones. */
export const GetEntities: Story = {
    render: () => html`
        <ha-ws-conditions-editor
            server-id="server"
            .conditionTypes=${getEntitiesConditionTypes()}
            .valueTypes=${GET_ENTITIES_VALUE_TYPES}
            .conditions=${{
                condition: 'and',
                conditions: [
                    {
                        condition: 'trigger_entity',
                        state: 'new',
                        property: 'entity_id',
                        operator: 'in_group',
                        values: [{ value: 'group.lights', valueType: 'str' }],
                    },
                    {
                        condition: 'device',
                        property: 'manufacturer',
                        operator: 'in',
                        values: [{ value: 'Acme, Globex', valueType: 'str' }],
                    },
                    {
                        condition: 'area',
                        property: 'aliases',
                        operator: 'contains',
                        values: [{ value: 'den', valueType: 'str' }],
                    },
                    {
                        condition: 'floor',
                        property: 'level',
                        operator: 'is_not_null',
                        values: [],
                    },
                    {
                        condition: 'label',
                        property: 'name',
                        operator: 'does_not_contain',
                        values: [{ value: 'spare', valueType: 'str' }],
                    },
                ],
            }}
        ></ha-ws-conditions-editor>
    `,
    play: async ({ canvasElement }) => {
        const el = editor(canvasElement);
        const labels = rows(el).map((row) =>
            row.querySelector('.condition-type-label')!.textContent!.trim(),
        );
        await expect(labels).toEqual([
            'Entity being tested',
            'Device',
            'Area',
            'Floor',
            'Label',
        ]);
        // is not null takes no value
        await expect(rows(el)[3].querySelector('.values-container')).toBeNull();
    },
};

export const Jsonata: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        onConditionsChanged: fn(),
        conditions: {
            condition: 'and',
            conditions: [
                { condition: 'jsonata', expression: '$entity().state = "on"' },
            ],
        },
    },
    play: async ({ canvasElement }) => {
        const input = leaf(canvasElement).querySelector('ha-ws-typed-input');
        await expect(input).toHaveProperty('value', '$entity().state = "on"');
    },
};

export const UnknownValues: Story = {
    args: {
        conditionTypes: defaultConditionTypes,
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'context',
                    property: 'payload',
                    propertyType: 'msg',
                    operator: 'sounds_like',
                    values: [{ value: 'on', valueType: 'str' }],
                    cast: 'date',
                },
                { condition: 'sun' },
            ],
        },
    },
    play: async ({ canvasElement }) => {
        const row = leaf(canvasElement);
        await expect(select(row, 'Operator')).toHaveValue('sounds_like');
        await expect(select(row, 'Cast')).toHaveValue('date');
        await expect(
            leaf(canvasElement, 1).querySelector('.condition-type-label'),
        ).toHaveTextContent('sun');
    },
};

export const PasteScroll: Story = {
    render: () => html`
        <ha-ws-conditions-editor
            server-id="server"
            .conditionTypes=${defaultConditionTypes}
            .conditions=${{
                condition: 'and',
                conditions: new Array(25).fill(0).map((_, i) => ({
                    id: `c-${i}`,
                    condition: 'entity',
                    entity: `light.entity_${i}`,
                    property: 'state',
                    operator: 'is',
                    values: [{ value: `${i}`, valueType: 'str' }],
                })),
            }}
        ></ha-ws-conditions-editor>
    `,
};

/** The first editor has a choice the second, a node's with no old state, lacks. */
export const PasteUnsupported: Story = {
    render: () => {
        const old = {
            condition: 'and',
            conditions: [
                {
                    condition: 'trigger_entity',
                    state: 'old',
                    property: 'state',
                    operator: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
            ],
        };
        return html`
            <ha-ws-conditions-editor
                server-id="server"
                .conditionTypes=${[triggerType]}
                .conditions=${old}
            ></ha-ws-conditions-editor>
            <ha-ws-conditions-editor
                server-id="server"
                .conditionTypes=${[nodeEntityType]}
                .conditions=${{
                    condition: 'and',
                    conditions: [
                        {
                            condition: 'trigger_entity',
                            property: 'state',
                            operator: 'is',
                            values: [{ value: 'on', valueType: 'str' }],
                        },
                    ],
                }}
            ></ha-ws-conditions-editor>
        `;
    },
    play: async ({ canvasElement, userEvent }) => {
        const source = editor(canvasElement);
        const target = host<HaConditionsEditor>(
            canvasElement,
            'ha-ws-conditions-editor',
            1,
        );
        const openMenu = (el: HaConditionsEditor) =>
            userEvent.click(
                rows(el)[0].querySelector<HTMLElement>('.menu-button')!,
            );

        await openMenu(source);
        await userEvent.click(await waitFor(() => menuItem(source, 'Copy')));
        await openMenu(target);

        const paste = await waitFor(() =>
            shadow<HTMLElement>(
                shadow(target, 'ha-ws-menu'),
                '[aria-disabled="true"]',
            ),
        );
        await expect(paste).toHaveTextContent('Not supported by this node');
        await userEvent.click(paste, { pointerEventsCheck: 0 });
        await expect(rows(target)).toHaveLength(1);
    },
};

export const FullDemo: Story = {
    parameters: { layout: 'fullscreen' },
    render: () =>
        html`<ha-ws-conditions-editor-demo></ha-ws-conditions-editor-demo>`,
};
