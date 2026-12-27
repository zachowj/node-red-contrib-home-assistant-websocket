import './HaConfigList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, shadow, shadowAll } from '../../test-helpers/play.js';
import { ENTITIES } from '../../test-helpers/sidebar-samples.js';
import type { ConfigListItem, HaConfigList } from './HaConfigList.js';

interface Args {
    items: ConfigListItem[];
    onEdit: (detail: { id: string }) => void;
    onSearch: (detail: { id: string }) => void;
}

const names = (canvasElement: HTMLElement) =>
    shadowAll(host(canvasElement, 'ha-ws-config-list'), '.name').map((el) =>
        el.textContent!.trim(),
    );

const meta: Meta<Args> = {
    title: 'Home Assistant/HaConfigList',
    tags: ['autodocs'],
    component: 'ha-ws-config-list',
    args: { onEdit: fn(), onSearch: fn() },
    render: (args) => html`
        <ha-ws-config-list
            style="width: 300px"
            filter-label="Type"
            search-label="Find uses"
            .items=${args.items}
            @config-edit=${(e: CustomEvent) => args.onEdit(e.detail)}
            @config-search=${(e: CustomEvent) => args.onSearch(e.detail)}
        ></ha-ws-config-list>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const WithTypes: Story = {
    args: { items: ENTITIES },
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host(canvasElement, 'ha-ws-config-list');
        await userEvent.click(shadowAll(el, '.name')[0]);
        await expect(args.onEdit).toHaveBeenLastCalledWith({ id: 'door' });
        await userEvent.click(shadowAll(el, '.count')[1]);
        await expect(args.onSearch).toHaveBeenLastCalledWith({ id: 'lamp' });

        await userEvent.selectOptions(
            shadow<HTMLSelectElement>(el, 'select'),
            'switch',
        );
        await waitFor(() =>
            expect(names(canvasElement)).toEqual(['Porch lamp', 'Pump']),
        );
    },
};

export const OneTypeLeft: Story = {
    args: { items: ENTITIES },
    play: async ({ canvasElement, userEvent }) => {
        const el = host<HaConfigList>(canvasElement, 'ha-ws-config-list');
        const select = shadow<HTMLSelectElement>(el, 'select');
        await userEvent.selectOptions(select, 'switch');
        el.items = [
            ENTITIES[1],
            { id: 'untyped', name: 'Without a type', count: 0 },
        ];
        await waitFor(() =>
            expect(names(canvasElement)).toEqual(['Porch lamp']),
        );
        await expect(select).toBeVisible();
        await expect(select.value).toBe('switch');
    },
};

export const Empty: Story = {
    args: { items: [] },
    play: async ({ canvasElement }) => {
        await expect(names(canvasElement)).toEqual([]);
    },
};

export const ManyRows: Story = {
    args: {
        items: Array.from({ length: 200 }, (_, i) => ({
            id: String(i),
            name:
                i % 5
                    ? `Device ${i}`
                    : `Device ${i} with a name that is much too long for the sidebar`,
            count: i * 7,
        })),
    },
};
