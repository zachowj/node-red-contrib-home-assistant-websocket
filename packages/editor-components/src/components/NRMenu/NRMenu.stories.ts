import './NRMenu.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, shadow } from '../../test-helpers/play.js';
import type { MenuSelectDetail, NRMenu } from './NRMenu.js';

const ITEMS = [
    { value: 'duplicate', label: 'Duplicate' },
    { value: 'copy', label: 'Copy' },
    { value: 'delete', label: 'Delete', danger: true },
];

const meta: Meta = {
    title: 'Extended Components/NRMenu',
    component: 'ha-ws-menu',
    args: { onSelect: fn() },
    render: (args) => {
        const menuOf = (e: Event) =>
            (e.currentTarget as HTMLElement).nextElementSibling as NRMenu;
        const toggle = (e: Event) => {
            const menu = menuOf(e);
            menu.anchor = e.currentTarget as HTMLElement;
            menu.open = !menu.open;
        };

        return html`<button type="button" @click=${toggle}>Actions</button>
            <ha-ws-menu
                .items=${ITEMS}
                @menu-select=${(e: CustomEvent<MenuSelectDetail>) =>
                    args.onSelect(e.detail.value)}
            ></ha-ws-menu>`;
    },
};

export default meta;

export const Closed: StoryObj = {};

export const SelectWithKeyboard: StoryObj = {
    play: async ({ args, canvasElement, userEvent }) => {
        const menu = host<NRMenu>(canvasElement, 'ha-ws-menu');
        const button = canvasElement.querySelector('button')!;

        button.focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() =>
            expect(button).toHaveAttribute('aria-expanded', 'true'),
        );

        await userEvent.keyboard('{ArrowDown}{Enter}');
        await expect(args.onSelect).toHaveBeenCalledWith('copy');
        await waitFor(() =>
            expect(button).toHaveAttribute('aria-expanded', 'false'),
        );
        await expect(menu.open).toBe(false);
        await expect(button).toHaveFocus();
    },
};

export const Open: StoryObj = {
    play: async ({ canvasElement, userEvent }) => {
        const menu = host<NRMenu>(canvasElement, 'ha-ws-menu');
        await userEvent.click(canvasElement.querySelector('button')!);
        await waitFor(() =>
            expect(shadow(menu, '[role="menuitem"].danger')).toBeVisible(),
        );
    },
};
