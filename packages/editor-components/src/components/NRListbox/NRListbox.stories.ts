import './NRListbox.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, userEvent, waitFor } from 'storybook/test';

import { host } from '../../test-helpers/play.js';
import type { ListboxItem, NRListbox } from './NRListbox.js';

const items = (n: number): ListboxItem[] =>
    Array.from({ length: n }, (_, i) => ({
        value: `sensor.item_${i}`,
        label: `Sensor ${i}`,
    }));

const meta: Meta = {
    title: 'Node-RED/NRListbox',
    tags: ['autodocs'],
    render: (args: Record<string, unknown>) => html`
        <ha-ws-listbox
            label="Entities"
            .items=${args.items as ListboxItem[]}
            ?virtual-focus=${args.virtualFocus as boolean}
            style="width: 260px;"
            @option-select=${(e: CustomEvent) =>
                (args.onOptionSelect as ((d: unknown) => void) | undefined)?.(
                    e.detail,
                )}
        ></ha-ws-listbox>
    `,
};
export default meta;
type Story = StoryObj;

export const Short: Story = {
    args: { items: items(8), virtualFocus: false },
};

export const ThousandsRovingFocus: Story = {
    args: { items: items(2000), virtualFocus: false, onOptionSelect: fn() },
    play: async ({ canvasElement, args }) => {
        const el = host<NRListbox>(canvasElement, 'ha-ws-listbox');
        await waitFor(() =>
            expect(el.querySelector('[role="option"]')).not.toBeNull(),
        );
        (el.querySelector('[role="option"]') as HTMLElement).focus();
        await userEvent.keyboard('{End}');
        await waitFor(() =>
            expect(document.activeElement?.textContent?.trim()).toBe(
                'Sensor 1999',
            ),
        );
        await userEvent.keyboard('{Enter}');
        expect(args.onOptionSelect).toHaveBeenLastCalledWith({
            value: 'sensor.item_1999',
            index: 1999,
        });
    },
};

export const VirtualFocusWithInput: Story = {
    args: { items: items(2000), virtualFocus: true },
    render: (args: Record<string, unknown>) => html`
        <input
            type="text"
            role="combobox"
            aria-label="Search entities"
            aria-controls="demo-list"
            @keydown=${(e: KeyboardEvent) => {
                const list = (e.currentTarget as HTMLElement)
                    .nextElementSibling as NRListbox;
                if (e.key === 'ArrowDown') list.moveActive(1);
                else if (e.key === 'ArrowUp') list.moveActive(-1);
                else return;
                e.preventDefault();
                (e.currentTarget as HTMLElement).setAttribute(
                    'aria-activedescendant',
                    list.activeDescendantId ?? '',
                );
            }}
        />
        <ha-ws-listbox
            id="demo-list"
            label="Entities"
            virtual-focus
            .items=${args.items as ListboxItem[]}
            style="width: 260px;"
        ></ha-ws-listbox>
    `,
    play: async ({ canvasElement }) => {
        const input = canvasElement.querySelector('input')!;
        input.focus();
        await userEvent.keyboard('{ArrowDown}{ArrowDown}');
        const id = input.getAttribute('aria-activedescendant')!;
        await waitFor(() =>
            expect(document.getElementById(id)?.textContent?.trim()).toBe(
                'Sensor 1',
            ),
        );
        expect(document.activeElement).toBe(input);
    },
};
