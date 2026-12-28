import './NRCombobox.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, shadow } from '../../test-helpers/play.js';
import type { NRCombobox } from './NRCombobox.js';

const KEYS = ['payload', 'payload.temperature', 'topic'];
const search = (query: string) =>
    KEYS.filter((key) => key.includes(query)).map((key) => ({
        value: key,
        label: key,
    }));

const meta: Meta = {
    title: 'Node-RED/NRCombobox',
    component: 'ha-ws-combobox',
    render: (args) =>
        html`<ha-ws-combobox
            label="Property"
            .search=${search}
            .value=${args.value ?? ''}
            ?disabled=${args.disabled}
            @value-changed=${(e: CustomEvent) => args.onValueChanged?.(e.detail)}
            style="width: 300px; border: 1px solid #ccc"
        ></ha-ws-combobox>`,
};

export default meta;
type Story = StoryObj;

export const PickASuggestion: Story = {
    args: { onValueChanged: fn() },
    play: async ({ canvasElement, args, userEvent }) => {
        const el = host<NRCombobox>(canvasElement, 'ha-ws-combobox');
        const input = shadow<HTMLInputElement>(el, 'input');
        await userEvent.type(input, 'temp');
        // the list first shows everything, then what the typed text matches
        await waitFor(() =>
            expect(shadow(el, '[role="status"]').textContent).toBe(
                'Results: 1',
            ),
        );
        await userEvent.keyboard('{ArrowDown}{Enter}');
        await expect(args.onValueChanged).toHaveBeenLastCalledWith({
            value: 'payload.temperature',
        });
    },
};

export const Disabled: Story = {
    args: { value: 'payload', disabled: true },
};

export const Empty: Story = {};

export const Invalid: Story = {
    render: () =>
        html`<ha-ws-combobox
            label="Property"
            value="payload."
            invalid
        ></ha-ws-combobox>`,
    play: async ({ canvasElement }) => {
        const el = host<NRCombobox>(canvasElement, 'ha-ws-combobox');
        await expect(shadow(el, 'input').getAttribute('aria-invalid')).toBe(
            'true',
        );
    },
};

export const NoMatches: Story = {
    play: async ({ canvasElement, userEvent }) => {
        const el = host<NRCombobox>(canvasElement, 'ha-ws-combobox');
        await userEvent.type(shadow<HTMLInputElement>(el, 'input'), 'zzz');
        await waitFor(() =>
            expect(shadow(el, '[role="status"]').textContent).toBe(
                'Results: 0',
            ),
        );
    },
};

export const SearchFailed: Story = {
    render: () =>
        html`<ha-ws-combobox
            label="Property"
            .search=${() => Promise.reject(new Error('offline'))}
            style="width: 300px; border: 1px solid #ccc"
        ></ha-ws-combobox>`,
    play: async ({ canvasElement, userEvent }) => {
        const el = host<NRCombobox>(canvasElement, 'ha-ws-combobox');
        await userEvent.click(shadow<HTMLInputElement>(el, 'input'));
        await waitFor(() =>
            expect(shadow(el, '.failed').textContent!.trim()).toBe(
                'Search failed',
            ),
        );
    },
};
