import './HaActionConvert.js';
import './HaActionForm.js';
import '../NRTypedInput/NRTypedInput.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, waitFor } from 'storybook/test';

import { actionLogic } from '../../test-helpers/action-form.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, shadow } from '../../test-helpers/play.js';
import type { HaActionConvert } from './HaActionConvert.js';
import type { HaActionForm } from './HaActionForm.js';

interface Args {
    action: string;
    data: string;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaActionForm',
    tags: ['autodocs'],
    component: 'ha-ws-action-form',
    args: { action: 'light.turn_on', data: '' },
    render: (args) => {
        const source = installFakeHaDataSource();
        source.set('story', 'services', {
            light: { turn_on: { description: 'Turns on a light.' } },
        });
        source.setDocumentationUrl(
            'story',
            'light',
            'https://www.home-assistant.io/integrations/light',
        );
        return html`<ha-ws-action-form
            label="Action"
            targets-label="Targets"
            data-label="Data"
            close-label="Close"
            server-id="story"
            .logic=${actionLogic()}
            .value=${{ action: args.action, targets: {}, fields: {} }}
        >
            <details>
                <summary>Advanced</summary>
                <ha-ws-typed-input
                    data-action-data
                    types='["jsonata","json"]'
                    .type=${'json'}
                    .value=${args.data}
                ></ha-ws-typed-input>
                <ha-ws-action-convert hidden></ha-ws-action-convert>
            </details>
        </ha-ws-action-form>`;
    },
};

export default meta;
type Story = StoryObj<Args>;

export const Picked: Story = {
    play: async ({ canvasElement }) => {
        const form = host<HaActionForm>(canvasElement, 'ha-ws-action-form');
        await waitFor(() =>
            expect(shadow(form, '#ha-action-description')).toHaveTextContent(
                'Turns on a light.',
            ),
        );
        await waitFor(() =>
            expect(shadow(form, '#ha-action-docs')).toBeVisible(),
        );
    },
};

export const NothingPicked: Story = { args: { action: '' } };

export const ConvertibleData: Story = {
    args: { data: '{"brightness": 5}' },
    play: async ({ canvasElement, userEvent }) => {
        const convert = host<HaActionConvert>(
            canvasElement,
            'ha-ws-action-convert',
        );
        await waitFor(() => expect(convert).toBeVisible());
        const details = convert.closest('details')!;
        await expect(details.open).toBe(true);
        await userEvent.click(shadow(convert, 'button'));
        await waitFor(() => expect(convert.hidden).toBe(true));
        await expect(details.open).toBe(false);
    },
};
