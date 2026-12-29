import './HaTagList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import type { HaTag } from '../../data/ha-data-source.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, pick, shadow, shadowAll } from '../../test-helpers/play.js';
import type { NRSelect } from '../NRSelect/NRSelect.js';
import type { HaTagList } from './HaTagList.js';

const ALL = '__ALL_TAGS__';

interface Args {
    value: string[];
    tags: HaTag[];
    onChange?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Tag list',
    args: {
        value: [ALL],
        tags: [
            { id: 'evening', name: 'Evening' },
            { id: 'door', name: 'Front door' },
        ],
        onChange: fn(),
    },
    // after the list asks, which drops what the source held
    render: (args) => {
        const source = installFakeHaDataSource();
        queueMicrotask(() =>
            setTimeout(() => source.set('server', 'tags', args.tags)),
        );
        return html`<ha-ws-tag-list
            label="Tags"
            server-id="server"
            all-value=${ALL}
            required
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-tag-list>`;
    },
};
export default meta;

type Story = StoryObj<Args>;

const list = (canvasElement: HTMLElement) =>
    host<HaTagList>(canvasElement, 'ha-ws-tag-list');

export const Tags: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);
        await el.updateComplete;
        await userEvent.click(shadow(el, '.add'));
        await el.updateComplete;
        const select = shadowAll<NRSelect>(el, 'ha-ws-select')[1];
        await waitFor(() => expect(select.items).toHaveLength(3));
        await pick(userEvent, select, 'door');
        await expect(args.onChange).toHaveBeenLastCalledWith([ALL, 'door']);
    },
};

export const NoTagsFound: Story = {
    args: { tags: [] },
    play: async ({ canvasElement }) => {
        const el = list(canvasElement);
        await waitFor(() =>
            expect(shadow(el, 'ha-ws-alert')).not.toHaveAttribute('hidden'),
        );
    },
};
