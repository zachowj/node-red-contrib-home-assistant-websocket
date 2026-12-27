import './HaAccordion.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, waitFor } from 'storybook/test';

import {
    accordionDetails as details,
    accordionSummary as summary,
} from '../../test-helpers/accordion.js';
import { host } from '../../test-helpers/play.js';

function accordion(canvasElement: HTMLElement): HTMLElement {
    return host<HTMLElement>(canvasElement, 'ha-ws-accordion');
}

function items(el: HTMLElement): HTMLElement[] {
    return [...el.querySelectorAll<HTMLElement>('ha-ws-accordion-item')];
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

export const Multiple: Story = {
    render: () => html`
        <ha-ws-accordion multiple>
            <ha-ws-accordion-item label="Server">
                <p>The servers.</p>
            </ha-ws-accordion-item>
            <ha-ws-accordion-item label="Entity">
                <p>The entities.</p>
            </ha-ws-accordion-item>
        </ha-ws-accordion>
    `,
    play: async ({ canvasElement, userEvent }) => {
        const [server, entity] = items(accordion(canvasElement));

        await expect(details(server).open).toBe(false);
        await expect(details(entity).open).toBe(false);
        await userEvent.click(summary(server));
        await userEvent.click(summary(entity));
        await waitFor(() => expect(details(entity).open).toBe(true));
        await expect(details(server).open).toBe(true);

        await userEvent.click(summary(server));
        await userEvent.click(summary(entity));
        await waitFor(() => expect(details(entity).open).toBe(false));
        await expect(details(server).open).toBe(false);
    },
};
