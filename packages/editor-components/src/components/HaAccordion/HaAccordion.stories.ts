import './HaAccordion.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, waitFor } from 'storybook/test';

import { host } from '../../test-helpers/play.js';

function accordion(canvasElement: HTMLElement): HTMLElement {
    return host<HTMLElement>(canvasElement, 'ha-ws-accordion');
}

function items(el: HTMLElement): HTMLElement[] {
    return [...el.querySelectorAll<HTMLElement>('ha-ws-accordion-item')];
}

function details(item: HTMLElement): HTMLDetailsElement {
    const element = item.shadowRoot?.querySelector('details');
    if (!element) throw new Error('accordion item has no details element');
    return element;
}

function summary(item: HTMLElement): HTMLElement {
    const element = item.shadowRoot?.querySelector('summary');
    if (!element) throw new Error('accordion item has no summary element');
    return element;
}

const meta: Meta = {
    title: 'Node-RED/HaAccordion',
    tags: ['autodocs'],
    component: 'ha-ws-accordion',
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
    render: () => html`
        <ha-ws-accordion>
            <ha-ws-accordion-item label="Connection">
                <p>Configure the Home Assistant connection.</p>
            </ha-ws-accordion-item>
            <ha-ws-accordion-item label="Config">
                <p>Configure state and context behavior.</p>
            </ha-ws-accordion-item>
            <ha-ws-accordion-item label="UI">
                <p>Configure editor display options.</p>
            </ha-ws-accordion-item>
        </ha-ws-accordion>
    `,
    play: async ({ canvasElement, userEvent }) => {
        const el = accordion(canvasElement);
        const [connection, config] = items(el);

        await waitFor(() => expect(details(connection).open).toBe(true));
        await userEvent.click(summary(config));
        await waitFor(() => expect(details(config).open).toBe(true));
        await expect(details(connection).open).toBe(false);

        await userEvent.click(summary(config));
        await waitFor(() => expect(details(config).open).toBe(true));
    },
};
