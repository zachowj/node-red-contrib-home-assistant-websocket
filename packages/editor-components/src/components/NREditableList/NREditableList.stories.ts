import './NREditableList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, shadow, shadowAll } from '../../test-helpers/play.js';
import type { NREditableList, RenderItem } from './NREditableList.js';

interface Args {
    label: string;
    sortable: boolean;
    value: string[];
    onChange?: (value: unknown) => void;
}

const renderItem: RenderItem<string> = (item, index, update) =>
    html`<input
        aria-label="Zone ${index + 1}"
        .value=${item}
        @change=${(e: Event) => update((e.target as HTMLInputElement).value)}
    />`;

const meta: Meta<Args> = {
    title: 'Node-RED/Editable list',
    args: {
        label: 'Zones',
        sortable: true,
        value: ['zone.home', 'zone.work'],
        onChange: fn(),
    },
    render: (args) =>
        html`<ha-ws-editable-list
            .label=${args.label}
            .sortable=${args.sortable}
            .renderItem=${renderItem}
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-editable-list>`,
};
export default meta;

type Story = StoryObj<Args>;

const list = (canvasElement: HTMLElement) =>
    host<NREditableList<string>>(canvasElement, 'ha-ws-editable-list');

export const Sortable: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);

        await userEvent.click(shadow(el, '.add'));
        await expect(args.onChange).toHaveBeenLastCalledWith([
            'zone.home',
            'zone.work',
            '',
        ]);

        shadowAll<HTMLElement>(el, '.handle')[0].focus();
        await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
        await expect(args.onChange).toHaveBeenLastCalledWith([
            'zone.work',
            'zone.home',
            '',
        ]);
        await waitFor(() =>
            expect(shadow(el, '[role="status"]').textContent).toContain(
                'Moved to position 2 of 3',
            ),
        );
    },
};

export const Unsortable: Story = {
    args: { sortable: false },
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);

        await expect(shadowAll(el, '.handle')).toHaveLength(0);
        await userEvent.click(shadow(el, '.remove'));
        await expect(args.onChange).toHaveBeenLastCalledWith(['zone.work']);
    },
};

export const Empty: Story = {
    args: { value: [] },
    play: async ({ canvasElement }) => {
        await expect(
            shadow(list(canvasElement), '.empty').textContent,
        ).toContain('No items');
    },
};

export const HeaderButton: Story = {
    args: { label: 'Tags' },
    render: (args) =>
        html`<ha-ws-editable-list
            .label=${args.label}
            .renderItem=${renderItem}
            .value=${args.value}
        >
            <button type="button" slot="header">Refresh</button>
        </ha-ws-editable-list>`,
    play: async ({ canvasElement }) => {
        const el = list(canvasElement);

        await expect(shadow(el, '.title').textContent).toBe('Tags');
        await expect(
            el.querySelector('button')!.getBoundingClientRect().width,
        ).toBeGreaterThan(0);
    },
};

export const Invalid: Story = {
    args: { value: [''] },
    render: (args) =>
        html`<ha-ws-editable-list
            .label=${args.label}
            .renderItem=${renderItem}
            .value=${args.value}
            required
            error="Required"
        ></ha-ws-editable-list>`,
    play: async ({ canvasElement }) => {
        const el = list(canvasElement);
        const rows = shadow(el, 'ol');

        await expect(rows).toHaveAttribute('aria-invalid', 'true');
        await expect(rows).toHaveAccessibleDescription('Required');
        await expect(shadow(el, '#error')).toBeVisible();
        await expect(getComputedStyle(shadow(el, '.box')).borderTopColor).toBe(
            'rgb(214, 97, 95)',
        );
    },
};
