import './HaPropertyCombobox.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, retype, shadow, shadowAll } from '../../test-helpers/play.js';

interface Args {
    value: string;
    items: string[];
    helper: string;
    error: string;
    disabled: boolean;
    onValueChanged?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Property combobox',
    args: {
        value: '',
        items: ['state', 'attributes.brightness', 'attributes.friendly_name'],
        helper: '',
        error: '',
        disabled: false,
        onValueChanged: fn(),
    },
    render: (args) =>
        html`<ha-ws-property-combobox
            label="Property"
            placeholder="state"
            .value=${args.value}
            .items=${args.items}
            .helper=${args.helper}
            .error=${args.error}
            .disabled=${args.disabled}
            @value-changed=${(e: CustomEvent) =>
                args.onValueChanged?.(e.detail.value)}
        ></ha-ws-property-combobox>`,
};
export default meta;

type Story = StoryObj<Args>;

export const Suggestions: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-property-combobox');
        const combobox = shadow(el, 'ha-ws-combobox');
        const input = shadow<HTMLInputElement>(combobox, 'input');

        await retype(userEvent, input, 'bright');
        await waitFor(() =>
            expect(shadowAll(combobox, '[role="option"]')).toHaveLength(1),
        );
        await userEvent.keyboard('{ArrowDown}{Enter}');

        await expect(args.onValueChanged).toHaveBeenLastCalledWith(
            'attributes.brightness',
        );
    },
};

export const Prefixed: Story = {
    render: (args) =>
        html`<ha-ws-property-combobox
            label="Property"
            .items=${args.items}
            .prefixes=${['new_state.', 'old_state.']}
        ></ha-ws-property-combobox>`,
    play: async ({ canvasElement, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-property-combobox');
        const combobox = shadow(el, 'ha-ws-combobox');
        const input = shadow<HTMLInputElement>(combobox, 'input');

        await retype(userEvent, input, 'bright');

        await waitFor(() =>
            expect(shadowAll(combobox, '[role="option"]')).toHaveLength(2),
        );
    },
};

export const TypedPath: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-property-combobox');
        const combobox = shadow(el, 'ha-ws-combobox');
        const input = shadow<HTMLInputElement>(combobox, 'input');

        await retype(userEvent, input, 'attributes.custom');
        await userEvent.keyboard('{Enter}');

        await expect(args.onValueChanged).toHaveBeenLastCalledWith(
            'attributes.custom',
        );
    },
};

export const NothingToSuggest: Story = {
    args: { items: [], value: 'state' },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-property-combobox');

        const combobox = shadow(el, 'ha-ws-combobox') as HTMLElement;
        await expect(
            shadow(combobox, 'input').getAttribute('placeholder'),
        ).toContain('No items available');
    },
};

export const AwaitingServerData: Story = {
    render: () => {
        installFakeHaDataSource();
        return html`<ha-ws-property-combobox
            label="Property"
            server-id="server"
        ></ha-ws-property-combobox>`;
    },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-property-combobox');

        await expect(el.shadowRoot!.querySelector('.status')).toBeNull();
    },
};

export const WithError: Story = {
    args: { error: 'A property is required.', helper: 'Such as state.' },
};

export const Disabled: Story = {
    args: { value: 'state', disabled: true },
};
