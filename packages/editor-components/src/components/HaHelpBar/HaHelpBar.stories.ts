import './HaHelpBar.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';

import { host, shadowAll } from '../../test-helpers/play.js';

interface Args {
    page?: string;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaHelpBar',
    tags: ['autodocs'],
    component: 'ha-ws-help-bar',
    args: { page: 'api' },
    render: (args) => html`
        <ha-ws-help-bar .page=${args.page}></ha-ws-help-bar>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const NodePage: Story = {
    play: async ({ canvasElement }) => {
        const [documentation] = shadowAll(
            host(canvasElement, 'ha-ws-help-bar'),
            'a',
        );
        await expect(documentation).toHaveAttribute(
            'href',
            expect.stringMatching(/\/node\/api\.html$/),
        );
    },
};

/** The documentation link goes to the home page */
export const WithoutPage: Story = {
    args: { page: undefined },
};

/** An editor language that nobody has proofread adds a link to Weblate */
export const NotProofread: Story = {
    beforeEach: () => {
        localStorage.setItem('editor-language', 'de');
        return () => localStorage.removeItem('editor-language');
    },
    play: async ({ canvasElement }) => {
        const links = shadowAll(host(canvasElement, 'ha-ws-help-bar'), 'a');
        await expect(links[3]).toHaveAttribute(
            'href',
            expect.stringMatching(/\/editor\/de\/$/),
        );
    },
};

/** A language that doesn't ship links to the Weblate project */
export const NotTranslated: Story = {
    beforeEach: () => {
        localStorage.setItem('editor-language', 'it');
        return () => localStorage.removeItem('editor-language');
    },
    play: async ({ canvasElement }) => {
        const links = shadowAll(host(canvasElement, 'ha-ws-help-bar'), 'a');
        await expect(links[3]).toHaveAttribute(
            'href',
            expect.stringMatching(
                /\/node-red-contrib-home-assistant-websocket\/$/,
            ),
        );
    },
};
