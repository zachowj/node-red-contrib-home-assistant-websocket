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

export const Empty: Story = {
    args: { items: [] },
};

export const Selected: Story = {
    render: () => html`
        <ha-ws-listbox
            label="Entities"
            value="sensor.item_900"
            .items=${items(2000)}
            style="width: 260px;"
        ></ha-ws-listbox>
    `,
    play: async ({ canvasElement }) => {
        const el = host<NRListbox>(canvasElement, 'ha-ws-listbox');
        await waitFor(() =>
            expect(
                el.querySelector('[tabindex="0"]')?.textContent?.trim(),
            ).toBe('Sensor 900'),
        );
    },
};

export const DisabledOption: Story = {
    args: {
        items: items(4).map((item, i) => ({ ...item, disabled: i === 1 })),
        onOptionSelect: fn(),
    },
    play: async ({ canvasElement, args }) => {
        const el = host<NRListbox>(canvasElement, 'ha-ws-listbox');
        await waitFor(() =>
            expect(el.querySelector('[aria-disabled="true"]')).not.toBeNull(),
        );
        await userEvent.click(el.querySelector('[aria-disabled="true"]')!);
        expect(args.onOptionSelect).not.toHaveBeenCalled();
    },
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
            aria-expanded="true"
            aria-label="Search entities"
            @focus=${(e: FocusEvent) => {
                const input = e.currentTarget as HTMLElement;
                const list = input.nextElementSibling as NRListbox;
                input.setAttribute('aria-controls', list.listboxId);
            }}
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

export const IconsAndTypeAhead: Story = {
    render: () => html`
        <ha-ws-listbox
            label="Types"
            .items=${['boolean', 'number', 'string'].map((name) => ({
                value: name,
                label: name,
                icon: '<svg viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="4"/></svg>',
            }))}
            style="width: 260px;"
        ></ha-ws-listbox>
    `,
    play: async ({ canvasElement }) => {
        const el = host<NRListbox>(canvasElement, 'ha-ws-listbox');
        const rows = () => [...el.querySelectorAll('[role="option"]')];
        await waitFor(() => expect(rows()).toHaveLength(3));
        await expect(rows()[0].querySelector('svg')).not.toBeNull();

        el.focus();
        await userEvent.keyboard('s');
        await waitFor(() =>
            expect(document.activeElement).toHaveTextContent('string'),
        );
    },
};

export const MixedIcons: Story = {
    render: () => {
        const items = [
            {
                value: 'with',
                label: 'With an icon',
                icon: '<svg viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="4"/></svg>',
            },
            { value: 'without', label: 'Without one' },
        ];
        return html`<ha-ws-listbox
                label="Aligned"
                align-icons
                .items=${items}
                style="width: 260px;"
            ></ha-ws-listbox>
            <ha-ws-listbox
                label="Not aligned"
                .items=${items}
                style="width: 260px;"
            ></ha-ws-listbox>`;
    },
    play: async ({ canvasElement }) => {
        const [aligned, plain] =
            canvasElement.querySelectorAll('ha-ws-listbox');
        const iconBoxes = (el: Element) =>
            el.querySelectorAll('[role="option"] .nrwc-icon');
        await waitFor(() => expect(iconBoxes(aligned)).toHaveLength(2));
        await waitFor(() => expect(iconBoxes(plain)).toHaveLength(1));
    },
};

export const MultiSelectWithDescriptions: Story = {
    render: () => html`
        <ha-ws-listbox
            label="Entities"
            row-height="40"
            two-line
            .selectedValues=${['light.kitchen', 'lock.front_door']}
            .items=${[
                ['light.kitchen', 'Kitchen Light'],
                ['light.office', 'Office Light'],
                ['lock.front_door', 'Front Door'],
            ].map(([value, label]) => ({ value, label, description: value }))}
            style="width: 260px;"
        ></ha-ws-listbox>
    `,
    play: async ({ canvasElement }) => {
        const el = host<NRListbox>(canvasElement, 'ha-ws-listbox');
        await waitFor(() =>
            expect(el.querySelectorAll('[aria-selected="true"]')).toHaveLength(
                2,
            ),
        );
        await expect(el.querySelector('.nrwc-description')).toHaveTextContent(
            'light.kitchen',
        );
    },
};
