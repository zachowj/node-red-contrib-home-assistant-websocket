import './HaDeviceForm.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, waitFor } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, shadow } from '../../test-helpers/play.js';
import type { HaDeviceForm } from './HaDeviceForm.js';

interface Args {
    device: string;
}

const temperature = {
    device_id: 'thermometer',
    domain: 'sensor',
    type: 'temperature',
};

const meta: Meta<Args> = {
    title: 'Home Assistant/HaDeviceForm',
    tags: ['autodocs'],
    component: 'ha-ws-device-form',
    args: { device: 'thermometer' },
    render: (args) => {
        const source = installFakeHaDataSource();
        source.set('story', 'areas', []);
        source.set('story', 'devices', [
            { id: 'thermometer', name: 'Thermometer' },
        ]);
        source.setDeviceEvents('story', 'trigger', 'thermometer', [
            temperature,
        ]);
        source.setDeviceFields('story', 'trigger', 'temperature', [
            { name: 'above', type: 'float' },
        ]);
        return html`<ha-ws-device-form
            label="Device"
            trigger-label="Trigger"
            action-label="Action"
            server-id="story"
            .value=${{ device: args.device, event: temperature }}
        ></ha-ws-device-form>`;
    },
};

export default meta;
type Story = StoryObj<Args>;

export const Loaded: Story = {
    play: async ({ canvasElement }) => {
        const form = host(canvasElement, 'ha-ws-device-form') as HaDeviceForm;
        await waitFor(() => expect(form.value?.event).toEqual(temperature));
        await expect(shadow(form, '#event')).not.toHaveAttribute('disabled');
    },
};

export const NoDevice: Story = {
    args: { device: '' },
    play: async ({ canvasElement }) => {
        const form = host(canvasElement, 'ha-ws-device-form') as HaDeviceForm;
        await form.updateComplete;
        await expect(shadow(form, '#event')).toHaveAttribute('disabled');
        await expect(form.value).toBeUndefined();
    },
};
