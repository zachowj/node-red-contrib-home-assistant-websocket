import './NROutputProperties.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, spyOn, waitFor } from 'storybook/test';

import {
    buttonNamed,
    host,
    pick,
    retype,
    shadow,
    shadowAll,
    type VaadinSelectLike,
} from '../../test-helpers/play.js';
import type { NRTypedInput } from '../NRTypedInput/NRTypedInput.js';
import type {
    NROutputProperties,
    OutputPropertyValue,
} from './NROutputProperties.js';

function properties(canvasElement: HTMLElement): NROutputProperties {
    return host<NROutputProperties>(canvasElement, 'ha-ws-output-properties');
}

/** The [key, value] typed inputs of each row. */
function rowInputs(el: NROutputProperties): [NRTypedInput, NRTypedInput][] {
    return shadowAll(el, '.property-row').map((row) => {
        const [key, value] =
            row.querySelectorAll<NRTypedInput>('ha-ws-typed-input');
        return [key, value];
    });
}

/** A typed input's text field: a plain input, or the combo box input of autocomplete types (msg). */
const textOf = (input: NRTypedInput) =>
    shadow<HTMLInputElement>(
        input,
        'input#input, vaadin-combo-box.ac-input input',
    );
const typeOf = (input: NRTypedInput) =>
    shadow<VaadinSelectLike>(input, 'ha-ws-select.type-select');

/** The values passed to the most recent values-changed event. */
function lastEmitted(spy: unknown): OutputPropertyValue[] {
    const calls = (spy as ReturnType<typeof fn>).mock.calls;
    if (calls.length === 0) throw new Error('values-changed was never emitted');
    return calls[calls.length - 1][0] as OutputPropertyValue[];
}

const meta: Meta = {
    title: 'Node-RED/NROutputProperties',
    tags: ['autodocs'],
    component: 'ha-ws-output-properties',
    argTypes: {
        keyTypes: { control: 'object' },
        valueTypes: { control: 'object' },
    },
};

export default meta;
type Story = StoryObj<{
    keyTypes: string[];
    valueTypes: string[];
    onValuesChanged?: (values: OutputPropertyValue[]) => void;
}>;

export const Default: Story = {
    args: {
        keyTypes: ['msg', 'flow', 'global'],
        valueTypes: ['str', 'num', 'bool', 'json', 'msg'],
        onValuesChanged: fn(),
    },
    render: (args) => html`
        <ha-ws-output-properties
            .keyTypes=${args.keyTypes}
            .valueTypes=${args.valueTypes}
            @values-changed=${(e: CustomEvent) => args.onValuesChanged?.(e.detail.values)}
        ></ha-ws-output-properties>
    `,
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = properties(canvasElement);
        const add = () => userEvent.click(shadow(el, 'button.add'));

        await step(
            '+ Add creates a row whose key type is one of keyTypes',
            async () => {
                await add();
                await waitFor(() => expect(rowInputs(el)).toHaveLength(1));
                const [key] = rowInputs(el)[0];
                await expect(args.keyTypes).toContain(key.type);
                // The emitted data matches what the row shows.
                await waitFor(() =>
                    expect(lastEmitted(args.onValuesChanged)).toEqual([
                        {
                            keyType: key.type,
                            keyValue: '',
                            valueType: 'str',
                            valueValue: '',
                        },
                    ]),
                );
            },
        );

        await step('editing the key and value emits the row', async () => {
            const [key, value] = rowInputs(el)[0];
            await retype(userEvent, textOf(key), 'payload.temp');
            // msg keys autocomplete: leave the field, as a user would, so its dropdown closes.
            await userEvent.tab();
            const autocomplete = shadow<HTMLElement & { opened: boolean }>(
                key,
                'vaadin-combo-box',
            );
            await waitFor(() => expect(autocomplete.opened).toBe(false));
            await pick(userEvent, typeOf(value), 'num');
            await retype(userEvent, textOf(value), '42');

            await waitFor(() =>
                expect(lastEmitted(args.onValuesChanged)).toEqual([
                    {
                        keyType: 'msg',
                        keyValue: 'payload.temp',
                        valueType: 'num',
                        valueValue: '42',
                    },
                ]),
            );
            await expect(el.getValues()).toEqual(
                lastEmitted(args.onValuesChanged),
            );
        });

        await step(
            'rows keep their values when another row is added and removed',
            async () => {
                await add();
                await waitFor(() => expect(rowInputs(el)).toHaveLength(2));
                await userEvent.click(
                    shadowAll<HTMLButtonElement>(el, 'button.remove')[1],
                );
                await waitFor(() => expect(rowInputs(el)).toHaveLength(1));

                const [key, value] = rowInputs(el)[0];
                await expect(textOf(key)).toHaveValue('payload.temp');
                await expect(textOf(value)).toHaveValue('42');
                await expect(lastEmitted(args.onValuesChanged)).toHaveLength(1);
            },
        );
    },
};

export const Programmatic: Story = {
    play: async ({ canvasElement, userEvent, step }) => {
        const el = properties(canvasElement);
        const button = (text: string) =>
            buttonNamed(canvasElement.querySelectorAll('button'), text);

        await step('Set Initial Values renders one row per value', async () => {
            await userEvent.click(button('Set Initial Values'));
            await waitFor(() => expect(rowInputs(el)).toHaveLength(3));
            const [key, value] = rowInputs(el)[2];
            await waitFor(() => expect(textOf(key)).toHaveValue('timestamp'));
            await expect(value.type).toBe('num');
            await expect(textOf(value)).toHaveValue('1234567890');
        });

        await step('Get Values reports what was set', async () => {
            const alert = spyOn(window, 'alert').mockImplementation(() => {});
            try {
                await userEvent.click(button('Get Values'));
                await expect(alert).toHaveBeenCalledOnce();
                const reported = JSON.parse(
                    alert.mock.calls[0][0] as string,
                ) as OutputPropertyValue[];
                await expect(reported.map((v) => v.keyValue)).toEqual([
                    'temperature',
                    'humidity',
                    'timestamp',
                ]);
            } finally {
                alert.mockRestore();
            }
        });

        await step('Clear All removes every row', async () => {
            await userEvent.click(button('Clear All'));
            await waitFor(() => expect(rowInputs(el)).toHaveLength(0));
            await expect(shadow(el, '.empty-state')).toBeVisible();
        });
    },
    render: () => {
        const initialValues: OutputPropertyValue[] = [
            {
                keyType: 'msg',
                keyValue: 'temperature',
                valueType: 'msg',
                valueValue: 'payload.temp',
            },
            {
                keyType: 'msg',
                keyValue: 'humidity',
                valueType: 'msg',
                valueValue: 'payload.humidity',
            },
            {
                keyType: 'msg',
                keyValue: 'timestamp',
                valueType: 'num',
                valueValue: '1234567890',
            },
        ];

        return html`
            <div style="display: flex; flex-direction: column; gap: 1rem;">
                <div style="display: flex; gap: 1rem;">
                    <button
                        @click=${() => {
                            const component = document.querySelector(
                                'ha-ws-output-properties',
                            );
                            if (component) {
                                component.setValues(initialValues);
                            }
                        }}
                    >
                        Set Initial Values
                    </button>
                    <button
                        @click=${() => {
                            const component = document.querySelector(
                                'ha-ws-output-properties',
                            );
                            if (component) {
                                const values = component.getValues();
                                // eslint-disable-next-line no-console
                                console.log('Current values:', values);
                                alert(JSON.stringify(values, null, 2));
                            }
                        }}
                    >
                        Get Values
                    </button>
                    <button
                        @click=${() => {
                            const component = document.querySelector(
                                'ha-ws-output-properties',
                            );
                            if (component) {
                                component.setValues([]);
                            }
                        }}
                    >
                        Clear All
                    </button>
                </div>
                <ha-ws-output-properties
                    .keyTypes=${['msg', 'flow', 'global']}
                    .valueTypes=${['str', 'num', 'bool', 'json', 'msg', 'flow', 'global']}
                    @values-changed=${(e: CustomEvent) => {
                        // eslint-disable-next-line no-console
                        console.log('Values changed:', e.detail.values);
                    }}
                ></ha-ws-output-properties>
            </div>
        `;
    },
};
