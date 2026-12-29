import './NRSelect.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    host,
    pick,
    selectButton,
    type SelectLike,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import type { NRSelectItem } from './NRSelect.js';

function select(canvasElement: HTMLElement): SelectLike {
    return host<SelectLike>(canvasElement, 'ha-ws-select');
}

/** What the closed select shows: its button's content. */
function shown(el: SelectLike) {
    const button = selectButton(el);
    return {
        text: button.textContent?.trim() ?? '',
        svg: button.querySelector('.nrwc-icon svg'),
    };
}

// Inline SVG icons for use in stories
const svgIconMsg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><path fill="#999" d="M0 2v7h3v3l3-3h7V2H0zm11 5H5.2L3 9.2V7H2V4h9v3z"/></svg>`;
const svgIconFlow = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="3.5" cy="6.5" r="2.5" fill="none" stroke="#999" stroke-width="1.2"/><circle cx="9.5" cy="6.5" r="2.5" fill="none" stroke="#999" stroke-width="1.2"/><line x1="6" y1="6.5" x2="7" y2="6.5" stroke="#999" stroke-width="1.2"/></svg>`;
const svgIconStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="1" y="11" font-size="11" font-family="serif" font-style="italic" fill="#999">az</text></svg>`;
const svgIconNum = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="1" y="11" font-size="11" font-family="sans-serif" font-weight="bold" fill="#999">#</text></svg>`;

const meta: Meta = {
    title: 'Node-RED/NRSelect',
    tags: ['autodocs'],
    render: (args: unknown) => {
        const a = args as {
            items: NRSelectItem[];
            value: string;
            arrowSide?: 'left' | 'right';
            hideArrow?: boolean;
            disabled?: boolean;
            showLabel?: boolean;
            onValueChanged?: (value: string) => void;
        };
        return html`
            <ha-ws-select
                label="Option"
                .items=${a.items}
                .value=${a.value}
                arrow-side=${a.arrowSide ?? 'right'}
                ?hide-arrow=${a.hideArrow}
                ?disabled=${a.disabled}
                ?show-label=${a.showLabel}
                style="width: 200px;"
                @value-changed=${(e: CustomEvent<{ value: string }>) => a.onValueChanged?.(e.detail.value)}
            ></ha-ws-select>
        `;
    },
    argTypes: {
        items: { control: 'object' },
        value: { control: 'text' },
        arrowSide: { control: { type: 'radio' }, options: ['right', 'left'] },
        hideArrow: { control: 'boolean' },
        disabled: { control: 'boolean' },
        showLabel: { control: 'boolean' },
    },
};

export default meta;
type Story = StoryObj;

const numbered: NRSelectItem[] = [1, 2, 3].map((n) => ({
    label: `Option ${n}`,
    value: String(n),
}));

export const Default: Story = {
    args: { items: numbered, value: '1', onValueChanged: fn() },
    play: async ({ canvasElement, args, userEvent }) => {
        const el = select(canvasElement);
        await waitFor(() => expect(shown(el).text).toBe('Option 1'));

        await pick(userEvent, el, '3');
        await expect(el.value).toBe('3');
        await expect(shown(el).text).toBe('Option 3');
        await expect(args.onValueChanged).toHaveBeenLastCalledWith('3');
    },
};

export const WithSvgIcons: Story = {
    args: {
        items: [
            { label: 'msg', value: 'msg', icon: svgIconMsg },
            { label: 'flow', value: 'flow', icon: svgIconFlow },
            { label: 'string', value: 'str', icon: svgIconStr },
            { label: 'number', value: 'num', icon: svgIconNum },
        ],
        value: 'msg',
        arrowSide: 'left',
        onValueChanged: fn(),
    },
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = select(canvasElement);

        await step('an item with an icon shows only the icon', async () => {
            await waitFor(() => expect(shown(el).svg).not.toBeNull());
            // the label stays, for screen readers only
            await expect(shown(el).text).toBe('msg');
        });

        await step('the list shows every icon and label', async () => {
            await userEvent.click(selectButton(el));
            const options = await waitFor(() => {
                const rows = shadowAll(el, '[role="option"]');
                expect(rows).toHaveLength(4);
                return rows;
            });
            await expect(
                options.every((o) => o.querySelector('.nrwc-icon svg')),
            ).toBe(true);
            await expect(options[1]).toHaveTextContent('flow');
            await userEvent.keyboard('{Escape}');
            await waitFor(() => expect(el.opened).toBe(false));
        });

        await step('picking an item shows its icon', async () => {
            await pick(userEvent, el, 'num');
            await expect(args.onValueChanged).toHaveBeenLastCalledWith('num');
            await waitFor(() => expect(shown(el).svg?.textContent).toBe('#'));
        });
    },
};

export const WithShownLabel: Story = {
    args: {
        items: [
            { label: 'number', value: 'num', icon: svgIconNum },
            { label: 'no icon', value: 'none' },
        ],
        value: 'num',
        showLabel: true,
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = select(canvasElement);
        await waitFor(() => expect(shown(el).svg).not.toBeNull());
        const label = shadow(el, '.value .text');
        await expect(label.textContent?.trim()).toBe('number');
        await expect(label.getBoundingClientRect().width).toBeGreaterThan(1);

        // the row without an icon keeps its room, so the texts line up
        await userEvent.click(selectButton(el));
        await waitFor(() =>
            expect(shadowAll(el, '[role="option"] .nrwc-icon')).toHaveLength(2),
        );
    },
};

export const WithFontAwesomeIcons: Story = {
    args: {
        items: [
            { label: 'database', value: 'database', icon: FA_ICONS.database },
            { label: 'settings', value: 'cog', icon: FA_ICONS.cog },
            { label: 'locked', value: 'lock', icon: FA_ICONS.lock },
        ],
        value: 'database',
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = select(canvasElement);
        await waitFor(() =>
            expect(shown(el).svg?.classList.contains('fa-icon')).toBe(true),
        );

        await pick(userEvent, el, 'lock');
        await waitFor(() => expect(el.value).toBe('lock'));
        // the glyph draws in its 13px box
        await waitFor(() => {
            const box = shown(el).svg!.getBoundingClientRect();
            expect(box.width).toBeGreaterThan(0);
            expect(box.height).toBeGreaterThan(0);
        });
    },
};

export const HiddenArrow: Story = {
    args: { items: numbered, value: '1', hideArrow: true },
    play: async ({ canvasElement }) => {
        const el = select(canvasElement);
        await waitFor(() => expect(shadow(el, '.arrow')).not.toBeVisible());
    },
};

export const UnknownValue: Story = {
    args: { items: numbered, value: 'gone' },
    play: async ({ canvasElement }) => {
        const el = select(canvasElement);
        await waitFor(() => expect(shown(el).text).toBe('gone'));
        await expect(el.value).toBe('gone');
    },
};

export const Disabled: Story = {
    args: { items: numbered, value: '2', disabled: true },
    play: async ({ canvasElement }) => {
        await expect(selectButton(select(canvasElement))).toBeDisabled();
    },
};

export const Empty: Story = {
    args: { items: [], value: '' },
    play: async ({ canvasElement, userEvent }) => {
        const el = select(canvasElement);
        await userEvent.click(selectButton(el));
        await expect(el.opened).toBe(false);
    },
};
