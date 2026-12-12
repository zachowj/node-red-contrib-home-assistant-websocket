import './NRSelect.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, pick, type VaadinSelectLike } from '../../test-helpers/play.js';

function select(canvasElement: HTMLElement): VaadinSelectLike {
    return host<VaadinSelectLike>(canvasElement, 'ha-ws-select');
}

/** What the collapsed select shows: its value button's content. */
function shown(el: VaadinSelectLike) {
    return {
        text: el.focusElement.textContent?.trim() ?? '',
        svg: el.focusElement.querySelector('svg'),
        faClass: el.focusElement.querySelector('i')?.className ?? null,
    };
}

// Inline SVG icons for use in stories
const svgIconMsg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><path fill="#999" d="M0 2v7h3v3l3-3h7V2H0zm11 5H5.2L3 9.2V7H2V4h9v3z"/></svg>`;
const svgIconFlow = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="3.5" cy="6.5" r="2.5" fill="none" stroke="#999" stroke-width="1.2"/><circle cx="9.5" cy="6.5" r="2.5" fill="none" stroke="#999" stroke-width="1.2"/><line x1="6" y1="6.5" x2="7" y2="6.5" stroke="#999" stroke-width="1.2"/></svg>`;
const svgIconStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="1" y="11" font-size="11" font-family="serif" font-style="italic" fill="#999">az</text></svg>`;
const svgIconNum = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="1" y="11" font-size="11" font-family="sans-serif" font-weight="bold" fill="#999">#</text></svg>`;
const svgIconBool = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="#999" stroke-width="1.3"/></svg>`;
const svgIconJson = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="0" y="11" font-size="10" font-family="monospace" fill="#999">{}</text></svg>`;

const meta: Meta = {
    title: 'Node-RED/NRSelect',
    tags: ['autodocs'],
    render: (args: unknown) => {
        const a = args as {
            items: { label: string; value: string; icon?: string }[];
            value: string;
            arrowSide: 'left' | 'right';
            hideArrow: boolean;
            onValueChanged?: (value: string) => void;
        };
        return html`
            <ha-ws-select
                .items=${a.items}
                .value=${a.value}
                arrow-side=${a.arrowSide}
                ?hide-arrow=${a.hideArrow}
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
    },
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
    args: {
        items: [
            { label: 'Option 1', value: '1' },
            { label: 'Option 2', value: '2' },
            { label: 'Option 3', value: '3' },
        ],
        value: '1',
        arrowSide: 'left',
        hideArrow: false,
        onValueChanged: fn(),
    },
    play: async ({ canvasElement, args, userEvent }) => {
        const el = select(canvasElement);
        // Items without icons show their label.
        await waitFor(() => expect(shown(el).text).toBe('Option 1'));

        await pick(userEvent, el, '3');
        await expect(el.value).toBe('3');
        await waitFor(() => expect(shown(el).text).toBe('Option 3'));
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
            { label: 'boolean', value: 'bool', icon: svgIconBool },
            { label: 'JSON', value: 'json', icon: svgIconJson },
        ],
        value: 'msg',
        arrowSide: 'left',
        hideArrow: false,
        onValueChanged: fn(),
    },
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = select(canvasElement);

        await step('items with an SVG icon show only the icon', async () => {
            await waitFor(() => expect(shown(el).svg).not.toBeNull());
            await expect(shown(el).text).toBe('');
        });

        await step(
            'the dropdown lists every item with its icon and label',
            async () => {
                await userEvent.click(el.focusElement);
                await waitFor(() => expect(el.opened).toBe(true));
                const options = [...el.querySelectorAll('vaadin-item')];
                // Each option is [icon wrapper span, label span]; the SVG icons contain text too.
                const labels = options.map(
                    (o) =>
                        o.querySelector(':scope > span:last-child')
                            ?.textContent,
                );
                await expect(labels).toEqual([
                    'msg',
                    'flow',
                    'string',
                    'number',
                    'boolean',
                    'JSON',
                ]);
                await expect(options.every((o) => o.querySelector('svg'))).toBe(
                    true,
                );
                await userEvent.keyboard('{Escape}');
                await waitFor(() => expect(el.opened).toBe(false));
            },
        );

        await step('picking an item shows its icon', async () => {
            const before = shown(el).svg?.outerHTML;
            await pick(userEvent, el, 'num');
            await expect(args.onValueChanged).toHaveBeenLastCalledWith('num');
            await waitFor(() =>
                expect(shown(el).svg?.outerHTML).not.toBe(before),
            );
            await expect(shown(el).svg?.textContent).toBe('#');
        });
    },
};

export const WithFontAwesomeIcons: Story = {
    args: {
        items: [
            { label: 'envelope', value: 'envelope', icon: 'fa fa-envelope-o' },
            { label: 'tag', value: 'tag', icon: 'fa fa-tag' },
            { label: 'comment', value: 'comment', icon: 'fa fa-comment' },
            { label: 'cog', value: 'cog', icon: 'fa fa-cog' },
            { label: 'star', value: 'star', icon: 'fa fa-star' },
        ],
        value: 'envelope',
        arrowSide: 'left',
        hideArrow: false,
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = select(canvasElement);
        await waitFor(() => expect(shown(el).faClass).toBe('fa fa-envelope-o'));

        await pick(userEvent, el, 'star');
        await waitFor(() => expect(shown(el).faClass).toBe('fa fa-star'));
        await expect(shown(el).text).toBe('');
    },
};

export const MixedSvgAndFontAwesome: Story = {
    args: {
        items: [
            { label: 'msg', value: 'msg', icon: svgIconMsg },
            { label: 'flow', value: 'flow', icon: svgIconFlow },
            { label: 'string', value: 'str', icon: svgIconStr },
            { label: 'envelope', value: 'envelope', icon: 'fa fa-envelope-o' },
            { label: 'tag', value: 'tag', icon: 'fa fa-tag' },
            { label: 'comment', value: 'comment', icon: 'fa fa-comment' },
        ],
        value: 'msg',
        arrowSide: 'left',
        hideArrow: false,
    },
};
