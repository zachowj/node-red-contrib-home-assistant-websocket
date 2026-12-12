import './VaadinSelectArrow.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    host,
    pick,
    shadow,
    type VaadinSelectLike,
} from '../test-helpers/play.js';

function select(canvasElement: HTMLElement): VaadinSelectLike {
    return host<VaadinSelectLike>(canvasElement, 'vaadin-select-arrow');
}

/** The dropdown arrow inside the select's shadow root. */
function toggleButton(el: VaadinSelectLike): HTMLElement {
    return shadow<HTMLElement>(el, '[part~="toggle-button"]');
}

const meta: Meta = {
    title: 'Extended Components/VaadinSelectArrow',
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
            <vaadin-select-arrow
                .items=${a.items}
                .value=${a.value}
                arrow-side=${a.arrowSide}
                ?hide-arrow=${a.hideArrow}
                style="width: 200px;"
                @value-changed=${(e: CustomEvent<{ value: string }>) => a.onValueChanged?.(e.detail.value)}
            ></vaadin-select-arrow>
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
        arrowSide: 'right',
        hideArrow: false,
        onValueChanged: fn(),
    },
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = select(canvasElement);

        await step(
            'shows the initial value with the arrow on the right',
            async () => {
                await expect(el.value).toBe('1');
                await expect(el.focusElement).toHaveTextContent('Option 1');
                await waitFor(() =>
                    expect(toggleButton(el).style.order).toBe(''),
                );
            },
        );

        await step(
            'picking an option updates the value and fires value-changed',
            async () => {
                await pick(userEvent, el, '2');
                await expect(el.value).toBe('2');
                await expect(el.focusElement).toHaveTextContent('Option 2');
                await expect(args.onValueChanged).toHaveBeenLastCalledWith('2');
            },
        );
    },
};

export const ArrowLeft: Story = {
    args: {
        items: [
            { label: 'Left Arrow', value: 'left' },
            { label: 'Right Arrow', value: 'right' },
        ],
        value: 'left',
        arrowSide: 'left',
        hideArrow: false,
    },
    play: async ({ canvasElement }) => {
        const el = select(canvasElement);
        await expect(el).toHaveAttribute('arrow-side', 'left');
        // order -1 moves the arrow before the value
        await waitFor(() => expect(toggleButton(el).style.order).toBe('-1'));
    },
};

export const HiddenArrow: Story = {
    args: {
        items: [
            { label: 'No Arrow 1', value: '1' },
            { label: 'No Arrow 2', value: '2' },
        ],
        value: '1',
        arrowSide: 'right',
        hideArrow: true,
    },
    play: async ({ canvasElement }) => {
        const el = select(canvasElement);
        await waitFor(() => expect(toggleButton(el)).not.toBeVisible());
        await expect(el.focusElement).toHaveTextContent('No Arrow 1');
    },
};

export const WithToggle: Story = {
    render: (args: unknown) => {
        const a = args as {
            items: { label: string; value: string }[];
            value: string;
            arrowSide: 'left' | 'right';
        };
        return html`
            <div style="display:flex; gap:8px; align-items:center;">
                <vaadin-select-arrow
                    id="arrow"
                    .items=${a.items}
                    .value=${a.value}
                    arrow-side=${a.arrowSide}
                    style="width: 200px;"
                ></vaadin-select-arrow>
                <button
                    @click=${() => {
                        const el = document.getElementById(
                            'arrow',
                        ) as HTMLElement & {
                            toggleArrowSide?: () => void;
                        };
                        el.toggleArrowSide?.();
                    }}
                >
                    Toggle Arrow Side
                </button>
            </div>
        `;
    },
    args: {
        items: [
            { label: 'Toggle 1', value: '1' },
            { label: 'Toggle 2', value: '2' },
        ],
        value: '1',
        arrowSide: 'right',
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = select(canvasElement);
        const toggle = canvasElement.querySelector('button');
        if (!toggle) throw new Error('no Toggle Arrow Side button');

        await userEvent.click(toggle);
        await waitFor(() => expect(el).toHaveAttribute('arrow-side', 'left'));
        await waitFor(() => expect(toggleButton(el).style.order).toBe('-1'));

        await userEvent.click(toggle);
        await waitFor(() => expect(el).toHaveAttribute('arrow-side', 'right'));
        await waitFor(() => expect(toggleButton(el).style.order).toBe(''));
    },
};
