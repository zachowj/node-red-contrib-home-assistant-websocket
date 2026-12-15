import './HaConditionsNodeEditor.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, spyOn, waitFor } from 'storybook/test';

import { host, shadowAll } from '../../test-helpers/play.js';
import type { HaConditionsNodeEditor } from './HaConditionsNodeEditor.js';

const meta: Meta = {
    title: 'Home Assistant/HaConditionsNodeEditor',
    tags: ['autodocs'],
    component: 'ha-ws-conditions-node-editor',
};

export default meta;
type Story = StoryObj;

export const Programmatic: Story = {
    render: () => html`
        <ha-ws-conditions-node-editor
            id="haoutputs"
        ></ha-ws-conditions-node-editor>
        <div style="display:flex; gap:8px; margin-top:8px">
            <button id="add">Add Output</button>
            <button id="get">Get Values</button>
            <button id="set">Set Values</button>
        </div>
        <script>
            (() => {
                const addBtn = document.getElementById('add');
                const getBtn = document.getElementById('get');
                const setBtn = document.getElementById('set');
                const comp = document.getElementById('haoutputs');
                addBtn.addEventListener('click', () => comp?.addOutput());
                getBtn.addEventListener('click', () =>
                    console.log('getValues', comp?.getValues?.()),
                );
                setBtn.addEventListener('click', () =>
                    comp?.setValues?.([
                        {
                            title: 'Programmatic A',
                            outputMode: 'default',
                            conditions: {
                                condition: 'and',
                                conditions: [
                                    {
                                        condition: 'entity',
                                        entity: 'light.living_room',
                                        property: 'state',
                                        operator: 'is',
                                        values: [
                                            { value: 'on', valueType: 'str' },
                                        ],
                                    },
                                ],
                            },
                        },
                        {
                            title: 'Programmatic B',
                            outputMode: 'default',
                            conditions: {
                                condition: 'and',
                                conditions: [
                                    {
                                        condition: 'context',
                                        property: 'payload',
                                        propertyType: 'flow',
                                        operator: 'is_not',
                                        values: [
                                            { value: '', valueType: 'str' },
                                        ],
                                    },
                                ],
                            },
                        },
                    ]),
                );
            })();
        </script>
    `,
    play: async ({ canvasElement, userEvent, step }) => {
        const el = host<HaConditionsNodeEditor>(
            canvasElement,
            'ha-ws-conditions-node-editor',
        );
        const button = (id: string) =>
            host<HTMLButtonElement>(canvasElement, `#${id}`);
        const panelCount = () => shadowAll(el, '.output').length;

        await step('Set Values replaces the outputs', async () => {
            await userEvent.click(button('set'));
            await waitFor(() => expect(panelCount()).toBe(2));
            const values = el.getValues();
            await expect(values.map((v) => v.conditions)).toMatchObject([
                { conditions: [{ condition: 'entity' }] },
                { conditions: [{ condition: 'context', operator: 'is_not' }] },
            ]);
        });

        await step(
            'Add Output (addOutput()) appends an empty output',
            async () => {
                await userEvent.click(button('add'));
                await waitFor(() => expect(panelCount()).toBe(3));
                await expect(el.getValues()[2]).toMatchObject({
                    title: 'Output 3',
                    outputMode: 'default',
                });
            },
        );

        await step('Get Values logs the current outputs', async () => {
            const log = spyOn(console, 'log').mockImplementation(() => {});
            try {
                await userEvent.click(button('get'));
                await expect(log).toHaveBeenCalledWith(
                    'getValues',
                    el.getValues(),
                );
            } finally {
                log.mockRestore();
            }
        });

        await step(
            'the value property round-trips through JSON (jQuery .val())',
            async () => {
                const json = JSON.stringify(el.value);
                el.value = '[]';
                await waitFor(() => expect(panelCount()).toBe(0));
                el.value = json;
                await waitFor(() => expect(panelCount()).toBe(3));
                await expect(el.getValues()).toEqual(JSON.parse(json));
            },
        );
    },
};
