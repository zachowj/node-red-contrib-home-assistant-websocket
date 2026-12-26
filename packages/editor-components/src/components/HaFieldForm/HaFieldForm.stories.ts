import './HaFieldForm.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, retype, shadow, shadowAll } from '../../test-helpers/play.js';
import type { FieldSection, FieldValue } from '../../utils/field-schema.js';
import type { HaFieldForm } from './HaFieldForm.js';

const schema: FieldSection[] = [
    {
        label: '',
        fields: [
            {
                name: 'message',
                label: 'Message',
                required: true,
                selector: { text: null },
            },
            {
                name: 'brightness',
                label: 'Brightness',
                selector: { number: { min: 0, max: 255 } },
            },
            {
                name: 'flash',
                label: 'Flash',
                selector: { boolean: null },
            },
        ],
    },
];

interface Args {
    schema: FieldSection[];
    value: FieldValue;
    onChange?: (value: FieldValue) => void;
    dataKeys?: string[];
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Field form',
    args: { schema, value: {}, onChange: fn() },
    beforeEach: () => {
        installFakeHaDataSource();
    },
    render: (args) =>
        html`<ha-ws-field-form
            server-id="demo"
            .schema=${args.schema}
            .value=${args.value}
            .dataKeys=${args.dataKeys ?? []}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-field-form>`,
};
export default meta;

type Story = StoryObj<Args>;

const form = (canvasElement: HTMLElement) =>
    host<HaFieldForm>(canvasElement, 'ha-ws-field-form');

/** A required field is live; an unticked optional one shows its input, inert. */
export const Empty: Story = {
    play: async ({ canvasElement }) => {
        const el = form(canvasElement);
        await waitFor(() => expect(el.shadowRoot).not.toBeNull());
        await expect(
            el.shadowRoot!.querySelector('#include-brightness'),
        ).not.toBeNull();
        await expect(
            el.shadowRoot!.querySelector('#include-message'),
        ).toBeNull();
        await expect(
            el.shadowRoot!.querySelectorAll('.control.off[inert]').length,
        ).toBeGreaterThan(0);
    },
};

/** Ticking an optional field shows its widget and stores a starting entry. */
export const IncludeOptionalField: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        await userEvent.click(shadow(el, '#include-flash'));
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    flash: expect.objectContaining({ type: 'value' }),
                }),
            ),
        );
    },
};

/** Typing in a text field stores a fixed value. */
export const TypeFixedValue: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        const field = shadow(el, 'ha-ws-text-field');
        const input = shadow<HTMLInputElement>(field, 'input');
        await retype(userEvent, input, 'hello');
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    message: { type: 'value', value: 'hello' },
                }),
            ),
        );
    },
};

/** A stored value comes back into the form and the form emits nothing. */
export const StoredValues: Story = {
    args: {
        value: {
            message: { type: 'value', value: 'Door open' },
            brightness: { type: 'value', value: 120 },
        },
    },
    play: async ({ args, canvasElement }) => {
        const el = form(canvasElement);
        const input = shadow<HTMLInputElement>(
            shadow(el, 'ha-ws-text-field'),
            'input',
        );
        await waitFor(() => expect(input.value).toBe('Door open'));
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

/** A field whose key the node's data sets says so, and stays editable. */
export const SetInData: Story = {
    args: {
        value: { message: { type: 'value', value: 'Door open' } },
        dataKeys: ['message'],
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const el = form(canvasElement);
        await waitFor(() =>
            expect(shadow(el, '.set-in-data').textContent?.trim()).toBe(
                'Set in Data',
            ),
        );
        await expect(
            el.shadowRoot!.querySelectorAll('.set-in-data'),
        ).toHaveLength(1);
        const field = shadow(el, 'ha-ws-text-field');
        await retype(userEvent, shadow<HTMLInputElement>(field, 'input'), 'hi');
        await waitFor(() =>
            expect(args.onChange).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    message: { type: 'value', value: 'hi' },
                }),
            ),
        );
    },
};

/** A stored value its control can't show is warned about, and kept. */
export const UnshowableValues: Story = {
    args: {
        schema: [
            {
                label: '',
                fields: [
                    {
                        name: 'wait',
                        label: 'Wait',
                        selector: { duration: {} },
                    },
                    {
                        name: 'flash',
                        label: 'Flash',
                        selector: { boolean: null },
                    },
                ],
            },
        ],
        value: {
            wait: { type: 'value', value: '00:05:00' },
            flash: { type: 'value', value: 'on' },
        },
    },
    play: async ({ args, canvasElement }) => {
        const el = form(canvasElement);
        const warning = (value: string) =>
            `Sends "${value}", which this field can't show. Change the field to replace it, or untick it to stop sending it.`;
        await waitFor(() =>
            expect(
                shadowAll(el, '.problem.value').map((p) =>
                    p.textContent?.trim(),
                ),
            ).toEqual([warning('00:05:00'), warning('on')]),
        );
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

/**
 * A colour temperature shows its field's unit and limits, in mired unless the
 * selector says kelvin, and a value outside them is warned about.
 */
export const ColorTemperature: Story = {
    args: {
        schema: [
            {
                label: '',
                fields: [
                    {
                        name: 'mired',
                        label: 'Mired',
                        selector: {
                            color_temp: { min_mireds: 153, max_mireds: 500 },
                        },
                    },
                    {
                        name: 'kelvin',
                        label: 'Kelvin',
                        selector: {
                            color_temp: {
                                unit: 'kelvin',
                                min: 2000,
                                max: 6500,
                            },
                        },
                    },
                ],
            },
        ],
        value: {
            mired: { type: 'value', value: 300 },
            kelvin: { type: 'value', value: 9000 },
        },
    },
    play: async ({ canvasElement }) => {
        const el = form(canvasElement);
        const box = (name: string) => {
            const field = shadow(el, `[data-control="${name}"]`);
            return [
                shadow(field, '.unit').textContent,
                shadow<HTMLInputElement>(field, 'input').placeholder,
            ];
        };
        await waitFor(() =>
            expect(box('mired')).toEqual(['mired', '153 – 500']),
        );
        await expect(box('kelvin')).toEqual(['K', '2000 – 6500']);
        await expect(
            shadowAll(el, '.problem.value').map((p) => p.textContent?.trim()),
        ).toEqual([
            'Home Assistant may reject a value outside the allowed range',
        ]);
    },
};
