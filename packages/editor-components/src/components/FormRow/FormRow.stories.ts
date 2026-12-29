import './NRTextField.js';
import './NRCheckbox.js';
import './NRCompoundField.js';
import './NRNumberField.js';
import './NRSelectField.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, pick, retype, shadow } from '../../test-helpers/play.js';
import type { NRSelect } from '../NRSelect/NRSelect.js';
import type { NRCheckbox } from './NRCheckbox.js';
import type { NRSelectField } from './NRSelectField.js';

interface Args {
    label: string;
    helper: string;
    error: string;
    required: boolean;
    onValueChanged?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Node-RED/Form rows',
    args: {
        label: 'Topic',
        helper: '',
        error: '',
        required: false,
        onValueChanged: fn(),
    },
};
export default meta;

type Story = StoryObj<Args>;

export const TextField: Story = {
    args: { helper: 'Sent as msg.topic.' },
    render: (args) =>
        html`<ha-ws-text-field
            .label=${args.label}
            .helper=${args.helper}
            .error=${args.error}
            .required=${args.required}
            @value-changed=${(e: CustomEvent) =>
                args.onValueChanged?.(e.detail.value)}
        ></ha-ws-text-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-text-field');
        const input = shadow<HTMLInputElement>(el, 'input');

        await userEvent.click(shadow(el, 'label'));
        await expect(el.shadowRoot!.activeElement).toBe(input);
        await userEvent.type(input, 'a');
        await expect(args.onValueChanged).toHaveBeenLastCalledWith('a');
    },
};

export const TextFieldWithError: Story = {
    ...TextField,
    args: {
        helper: 'Sent as msg.topic.',
        error: 'Topic is required.',
        required: true,
    },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-text-field');
        const input = shadow(el, 'input');

        await expect(input.getAttribute('aria-describedby')).toBe(
            'error helper',
        );
        await expect(input.getAttribute('aria-invalid')).toBe('true');
        await expect(input.getAttribute('aria-required')).toBe('true');
    },
};

export const LongLabel: Story = {
    ...TextField,
    args: {
        label: 'Zustandsänderungsbenachrichtigung der auslösenden Entität',
    },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-text-field');
        const label = shadow(el, 'label');

        await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
    },
};

export const Checkbox: Story = {
    args: { label: 'Output initially', helper: 'Also send on deploy.' },
    render: (args) =>
        html`<ha-ws-checkbox
            .label=${args.label}
            .helper=${args.helper}
            .error=${args.error}
            .required=${args.required}
            @value-changed=${(e: CustomEvent) =>
                args.onValueChanged?.(e.detail.value)}
        ></ha-ws-checkbox>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host<NRCheckbox>(canvasElement, 'ha-ws-checkbox');

        await userEvent.click(shadow(el, 'label'));
        await expect(el.checked).toBe(true);
        await expect(args.onValueChanged).toHaveBeenLastCalledWith(true);
    },
};

export const CheckboxWithError: Story = {
    ...Checkbox,
    args: { label: 'Output initially', error: 'Pick one.', required: true },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-checkbox');

        await expect(shadow(el, 'input').getAttribute('aria-invalid')).toBe(
            'true',
        );
    },
};

export const CheckboxDisabled: Story = {
    render: () =>
        html`<ha-ws-checkbox label="Off" disabled></ha-ws-checkbox>
            <ha-ws-checkbox label="On" checked disabled></ha-ws-checkbox>`,
    play: async ({ canvasElement, userEvent }) => {
        const [off, on] =
            canvasElement.querySelectorAll<NRCheckbox>('ha-ws-checkbox');
        await off.updateComplete;
        await on.updateComplete;
        await expect(shadow(off, 'input')).toBeDisabled();
        await expect(shadow(on, 'input')).toBeDisabled();

        await userEvent.click(shadow(off, 'label'));
        await expect(off.checked).toBe(false);
        await expect(on.checked).toBe(true);
    },
};

export const SelectField: Story = {
    args: { label: 'Event type' },
    render: (args) =>
        html`<ha-ws-select-field
            .label=${args.label}
            .helper=${args.helper}
            .error=${args.error}
            .required=${args.required}
            value="start"
            @value-changed=${(e: CustomEvent) =>
                args.onValueChanged?.(e.detail.value)}
        >
            <option value="start">Event start</option>
            <option value="end">Event end</option>
        </ha-ws-select-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host<NRSelectField>(canvasElement, 'ha-ws-select-field');
        const select = shadow<NRSelect>(el, 'ha-ws-select');

        await pick(userEvent, select, 'end');

        await expect(el.value).toBe('end');
        await expect(args.onValueChanged).toHaveBeenLastCalledWith('end');
    },
};

const bolt =
    '<svg viewBox="0 0 13 13"><path d="M7 0 2 8h4l-1 5 6-8H7z"/></svg>';

export const SelectFieldWithOptionIcons: Story = {
    render: () =>
        html`<ha-ws-select-field label="Event" value="on">
            <option value="on" data-icon=${bolt}>Turned on</option>
            <option value="other">Other event</option>
        </ha-ws-select-field>`,
    play: async ({ canvasElement, userEvent }) => {
        const el = host<NRSelectField>(canvasElement, 'ha-ws-select-field');
        const select = shadow<NRSelect>(el, 'ha-ws-select');

        await expect(
            shadow(select, 'button').querySelector('.nrwc-icon svg'),
        ).not.toBeNull();
        await pick(userEvent, select, 'other');
        await expect(
            shadow(select, 'button').querySelector('.nrwc-icon svg'),
        ).toBeNull();
    },
};

export const SelectFieldWithUnknownValue: Story = {
    args: { label: 'Event type', error: 'Pick one.' },
    render: (args) =>
        html`<ha-ws-select-field
            .label=${args.label}
            .error=${args.error}
            value="paused"
        >
            <option value="start">Event start</option>
        </ha-ws-select-field>`,
    play: async ({ canvasElement }) => {
        const el = host<NRSelectField>(canvasElement, 'ha-ws-select-field');
        const select = shadow(el, 'ha-ws-select');

        await expect(shadow(select, 'button').textContent?.trim()).toBe(
            'paused',
        );
        await expect(
            shadow(select, 'button').getAttribute('aria-invalid'),
        ).toBe('true');
    },
};

export const CompoundField: Story = {
    args: { label: 'For', helper: 'How long the state must hold.' },
    render: (args) =>
        html`<ha-ws-compound-field
            .label=${args.label}
            .helper=${args.helper}
            .error=${args.error}
            .required=${args.required}
        >
            <input type="text" aria-label="Duration" />
            <select aria-label="Units">
                <option>seconds</option>
                <option>minutes</option>
            </select>
        </ha-ws-compound-field>`,
    play: async ({ canvasElement, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-compound-field');

        await userEvent.click(shadow(el, 'label'));
        await expect(document.activeElement).toBe(el.querySelector('input'));
        await userEvent.tab();
        await expect(document.activeElement).toBe(el.querySelector('select'));
    },
};

export const BareControl: Story = {
    name: 'Label only as a name (bare)',
    render: () =>
        html`<ha-ws-text-field bare label="Topic"></ha-ws-text-field>`,
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-text-field');
        const input = shadow<HTMLInputElement>(el, 'input');

        await expect(input.getBoundingClientRect().left).toBe(
            el.getBoundingClientRect().left,
        );
        await expect(input.labels?.[0]).toHaveTextContent('Topic');
    },
};

export const CompoundFieldWithError: Story = {
    ...CompoundField,
    args: { label: 'For', error: 'Enter a number.' },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-compound-field');

        await expect(
            el.querySelector('input')!.getAttribute('aria-invalid'),
        ).toBe('true');
    },
};

export const NumberField: Story = {
    args: { label: 'Max results', helper: 'At least 1.' },
    render: (args) =>
        html`<ha-ws-number-field
            min="1"
            value="2"
            .label=${args.label}
            .helper=${args.helper}
            .error=${args.error}
            .required=${args.required}
            @value-changed=${(e: CustomEvent) =>
                args.onValueChanged?.(e.detail.value)}
        ></ha-ws-number-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-number-field');
        const input = shadow<HTMLInputElement>(el, 'input');

        await userEvent.click(shadow(el, 'label'));
        await expect(el.shadowRoot!.activeElement).toBe(input);
        await retype(userEvent, input, '15');
        await expect(args.onValueChanged).toHaveBeenLastCalledWith('15');
    },
};

export const NumberFieldWithUnreadableValue: Story = {
    args: { label: 'Max results' },
    render: (args) =>
        html`<ha-ws-number-field
            value="{{ count }}"
            .label=${args.label}
        ></ha-ws-number-field>`,
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-number-field');
        const input = shadow<HTMLInputElement>(el, 'input');

        await expect(input.type).toBe('text');
        await expect(input.value).toBe('{{ count }}');
    },
};

export const NumberFieldEmpty: Story = {
    args: { label: 'Max results' },
    render: (args) =>
        html`<ha-ws-number-field
            placeholder="1"
            .label=${args.label}
        ></ha-ws-number-field>`,
};

export const NumberFieldWithError: Story = {
    ...NumberFieldEmpty,
    args: { label: 'Max results', error: 'Enter a number.', required: true },
    render: (args) =>
        html`<ha-ws-number-field
            .label=${args.label}
            .error=${args.error}
            .required=${args.required}
        ></ha-ws-number-field>`,
};

export const NumberFieldDisabled: Story = {
    render: () =>
        html`<ha-ws-number-field
            label="Max results"
            value="2"
            disabled
        ></ha-ws-number-field>`,
};
