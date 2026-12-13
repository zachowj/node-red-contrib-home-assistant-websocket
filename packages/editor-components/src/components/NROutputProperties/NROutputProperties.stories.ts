import './NROutputProperties.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    host,
    pick,
    retype,
    selectButton,
    type SelectLike,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import type {
    NRTypedInput,
    TypedInputType,
} from '../NRTypedInput/NRTypedInput.js';
import type {
    NROutputProperties,
    OutputProperty,
} from './NROutputProperties.js';

const TRIGGER_ID: TypedInputType = {
    value: 'triggerId',
    label: 'entity id',
    hasValue: false,
};

const SAMPLE: OutputProperty[] = [
    {
        property: 'payload',
        propertyType: 'msg',
        value: '',
        valueType: 'triggerId',
    },
    {
        property: 'count',
        propertyType: 'flow',
        value: '3',
        valueType: 'num',
    },
];

function properties(canvasElement: HTMLElement): NROutputProperties {
    return host<NROutputProperties>(canvasElement, 'ha-ws-output-properties');
}

const list = (el: NROutputProperties) => shadow(el, 'ha-ws-editable-list');

/** The [property, value] typed inputs of each row. */
function rowInputs(el: NROutputProperties): [NRTypedInput, NRTypedInput][] {
    return shadowAll(list(el), '.row').map((row) => {
        const [name, value] =
            row.querySelectorAll<NRTypedInput>('ha-ws-typed-input');
        return [name, value];
    });
}

/** A typed input's text field: a plain input, or a combobox's (msg). */
const textOf = (input: NRTypedInput) => {
    const combobox = input.shadowRoot?.querySelector('ha-ws-combobox');
    return combobox
        ? shadow<HTMLInputElement>(combobox, 'input')
        : shadow<HTMLInputElement>(input, 'input#input');
};
const typeOf = (input: NRTypedInput) =>
    shadow<SelectLike>(input, 'ha-ws-select.type-select');

type Args = {
    valueTypes: (string | TypedInputType)[];
    value: OutputProperty[];
    onChange?: (value: OutputProperty[]) => void;
};

const meta: Meta<Args> = {
    title: 'Node-RED/NROutputProperties',
    tags: ['autodocs'],
    component: 'ha-ws-output-properties',
    args: {
        valueTypes: [TRIGGER_ID, 'str', 'num', 'bool', 'json', 'msg'],
        value: [],
        onChange: fn(),
    },
    render: (args) => html`
        <ha-ws-output-properties
            .valueTypes=${args.valueTypes}
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-output-properties>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Empty: Story = {
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = properties(canvasElement);
        const add = () => userEvent.click(shadow(list(el), 'button.add'));

        await step('Add creates a row with the default types', async () => {
            await add();
            await waitFor(() => expect(rowInputs(el)).toHaveLength(1));
            await expect(args.onChange).toHaveBeenLastCalledWith([
                {
                    property: '',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'str',
                },
            ]);
        });

        await step('editing both sides emits the row', async () => {
            const [name, value] = rowInputs(el)[0];
            await retype(userEvent, textOf(name), 'payload.temp');
            // a combobox commits its text when the user leaves the field
            await userEvent.tab();
            await pick(userEvent, typeOf(value), 'num');
            await retype(userEvent, textOf(value), '42');

            await waitFor(() =>
                expect(args.onChange).toHaveBeenLastCalledWith([
                    {
                        property: 'payload.temp',
                        propertyType: 'msg',
                        value: '42',
                        valueType: 'num',
                    },
                ]),
            );
        });

        await step(
            'rows keep their values when another row is added and removed',
            async () => {
                await add();
                await waitFor(() => expect(rowInputs(el)).toHaveLength(2));
                await userEvent.click(
                    shadowAll<HTMLButtonElement>(
                        list(el),
                        '.row > button.remove',
                    )[1],
                );
                await waitFor(() => expect(rowInputs(el)).toHaveLength(1));

                const [name, value] = rowInputs(el)[0];
                await expect(textOf(name)).toHaveValue('payload.temp');
                await expect(textOf(value)).toHaveValue('42');
            },
        );
    },
};

export const CustomTypes: Story = {
    args: { value: SAMPLE },
    play: async ({ canvasElement, args }) => {
        const el = properties(canvasElement);

        await waitFor(() => expect(rowInputs(el)).toHaveLength(2));
        await waitFor(() =>
            expect(selectButton(typeOf(rowInputs(el)[0][1]))).toHaveTextContent(
                'entity id',
            ),
        );
        await expect(el.value).toEqual(SAMPLE);
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

export const UnknownType: Story = {
    args: { value: [{ ...SAMPLE[0], value: 'x', valueType: 'mystery' }] },
    play: async ({ canvasElement, args }) => {
        const el = properties(canvasElement);

        await waitFor(() => expect(rowInputs(el)).toHaveLength(1));
        const [, value] = rowInputs(el)[0];
        await waitFor(() =>
            expect(selectButton(typeOf(value))).toHaveTextContent(
                'mystery (unavailable)',
            ),
        );
        await expect(textOf(value)).toHaveValue('x');
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

export const WithoutHeader: Story = {
    args: { value: SAMPLE },
    play: async ({ canvasElement }) => {
        const el = properties(canvasElement);
        await waitFor(() => expect(rowInputs(el)).toHaveLength(2));
        await expect(list(el).shadowRoot!.querySelector('.title')).toBeNull();
    },
    render: (args) => html`
        <ha-ws-output-properties
            .showHeader=${false}
            .valueTypes=${args.valueTypes}
            .value=${args.value}
        ></ha-ws-output-properties>
    `,
};
