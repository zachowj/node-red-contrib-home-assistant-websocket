import './HaConditionsNodeEditor.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    buttonNamed,
    host,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import type { HaConditionsEditor } from '../HaConditionsEditor/HaConditionsEditor.js';
import type { NROutputProperties } from '../NROutputProperties/NROutputProperties.js';
import type {
    HaConditionsNodeEditor,
    OutputValue,
} from './HaConditionsNodeEditor.js';

function nodeEditor(canvasElement: HTMLElement): HaConditionsNodeEditor {
    return host<HaConditionsNodeEditor>(
        canvasElement,
        'ha-ws-conditions-node-editor',
    );
}

const panels = (el: HaConditionsNodeEditor) =>
    shadowAll<HTMLElement>(el, '.output');
const titles = (el: HaConditionsNodeEditor) =>
    panels(el).map((p) => p.querySelector('.panel-title')?.textContent?.trim());

function inPanel<T extends Element>(panel: HTMLElement, selector: string): T {
    const found = panel.querySelector<T>(selector);
    if (!found) throw new Error(`output panel has no ${selector}`);
    return found;
}

/** The outputs passed to the most recent outputs-changed event. */
function lastEmitted(spy: unknown): OutputValue[] {
    const calls = (spy as ReturnType<typeof fn>).mock.calls;
    if (calls.length === 0)
        throw new Error('outputs-changed was never emitted');
    return calls[calls.length - 1][0] as OutputValue[];
}

const meta: Meta = {
    title: 'Home Assistant/HaConditionsNodeEditor',
    tags: ['autodocs'],
    component: 'ha-ws-conditions-node-editor',
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
    args: { onOutputsChanged: fn() },
    render: (args) => html`
        <ha-ws-conditions-node-editor
            @outputs-changed=${(e: CustomEvent<{ outputs: OutputValue[] }>) =>
                (args.onOutputsChanged as (outputs: OutputValue[]) => void)(
                    e.detail.outputs,
                )}
        ></ha-ws-conditions-node-editor>
    `,
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = nodeEditor(canvasElement);

        await step(
            'starts with one open output and no conditions',
            async () => {
                await expect(titles(el)).toEqual(['Output 1']);
                await expect(inPanel(panels(el)[0], 'details')).toHaveAttribute(
                    'open',
                );
                await expect(el.getValues()).toEqual([
                    {
                        title: 'Output 1',
                        outputMode: 'default',
                        conditions: { condition: 'and', conditions: [] },
                    },
                ]);
            },
        );

        await step(
            'a condition added in the nested editor reaches the output',
            async () => {
                const conditions = inPanel<HaConditionsEditor>(
                    panels(el)[0],
                    'ha-ws-conditions-editor',
                );
                await userEvent.click(
                    buttonNamed(
                        shadowAll(conditions, 'button'),
                        '+ Add Condition',
                    ),
                );
                const menu = shadow(conditions, 'ha-ws-menu');
                const context = await waitFor(() =>
                    buttonNamed(shadowAll(menu, 'button'), 'Context'),
                );
                await userEvent.click(context);

                await waitFor(() =>
                    expect(
                        lastEmitted(args.onOutputsChanged)[0].conditions,
                    ).toMatchObject({
                        conditions: [{ condition: 'context' }],
                    }),
                );
                await expect(el.getValues()[0].conditions).toMatchObject({
                    conditions: [{ condition: 'context' }],
                });
            },
        );

        await step(
            'Custom output mode adds output properties to the value',
            async () => {
                const mode = inPanel<HTMLSelectElement>(
                    panels(el)[0],
                    'select.output-mode',
                );
                await userEvent.selectOptions(mode, 'custom');
                const props = await waitFor(() =>
                    inPanel<NROutputProperties>(
                        panels(el)[0],
                        'ha-ws-output-properties',
                    ),
                );
                await userEvent.click(
                    shadow(shadow(props, 'ha-ws-editable-list'), 'button.add'),
                );

                await waitFor(() =>
                    expect(el.getValues()[0].outputProperties).toHaveLength(1),
                );
                await expect(el.getValues()[0].outputMode).toBe('custom');
                await expect(
                    lastEmitted(args.onOutputsChanged)[0].outputProperties,
                ).toHaveLength(1);
            },
        );

        await step(
            'Use default drops the output properties again',
            async () => {
                const mode = inPanel<HTMLSelectElement>(
                    panels(el)[0],
                    'select.output-mode',
                );
                await userEvent.selectOptions(mode, 'default');
                await waitFor(() =>
                    expect(
                        panels(el)[0].querySelector('ha-ws-output-properties'),
                    ).toBeNull(),
                );
                await expect(el.getValues()[0]).not.toHaveProperty(
                    'outputProperties',
                );

                // Switching back to Custom starts from an empty list, not the discarded rows.
                await userEvent.selectOptions(mode, 'custom');
                const props = await waitFor(() =>
                    inPanel<NROutputProperties>(
                        panels(el)[0],
                        'ha-ws-output-properties',
                    ),
                );
                await expect(el.getValues()[0].outputProperties).toEqual([]);
                await expect(
                    shadowAll(shadow(props, 'ha-ws-editable-list'), '.row'),
                ).toHaveLength(0);
                await userEvent.selectOptions(mode, 'default');
                await waitFor(() =>
                    expect(
                        panels(el)[0].querySelector('ha-ws-output-properties'),
                    ).toBeNull(),
                );
            },
        );

        await step('outputs are added, removed and renumbered', async () => {
            const add = shadow(el, 'button.add');
            await userEvent.click(add);
            await userEvent.click(add);
            await waitFor(() =>
                expect(titles(el)).toEqual([
                    'Output 1',
                    'Output 2',
                    'Output 3',
                ]),
            );
            // A new output opens so it can be edited right away.
            await waitFor(() =>
                expect(inPanel(panels(el)[2], 'details')).toHaveAttribute(
                    'open',
                ),
            );

            await userEvent.click(
                buttonNamed(panels(el)[0].querySelectorAll('button'), 'Remove'),
            );
            await waitFor(() =>
                expect(titles(el)).toEqual(['Output 1', 'Output 2']),
            );
            await expect(lastEmitted(args.onOutputsChanged)).toHaveLength(2);
            // The first output (and its condition) is the one that went.
            await expect(el.getValues()[0].conditions).toEqual({
                condition: 'and',
                conditions: [],
            });
        });
    },
};

export const WithConditions: Story = {
    name: 'Pre-loaded conditions',
    render: () => html`
        <ha-ws-conditions-node-editor
            id="cne-with"
        ></ha-ws-conditions-node-editor>
        <script>
            (() => {
                const el = document.getElementById('cne-with');
                el.setValues([
                    {
                        title: 'Output 1',
                        outputMode: 'default',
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
                                    values: [
                                        { value: 'lights', valueType: 'str' },
                                    ],
                                },
                            ],
                        },
                    },
                ]);
            })();
        </script>
    `,
    play: async ({ canvasElement }) => {
        const el = nodeEditor(canvasElement);
        await waitFor(() =>
            expect(el.getValues()[0].conditions).toMatchObject({
                conditions: [{}, {}],
            }),
        );
        const conditions = inPanel<HaConditionsEditor>(
            panels(el)[0],
            'ha-ws-conditions-editor',
        );
        await waitFor(() =>
            expect(shadowAll(conditions, '.condition-row')).toHaveLength(2),
        );
        await expect(el.getValues()[0].conditions).toMatchObject({
            condition: 'and',
            conditions: [
                { condition: 'entity', entity: 'light.living_room' },
                { condition: 'context', property: 'payload.topic' },
            ],
        });
    },
};
