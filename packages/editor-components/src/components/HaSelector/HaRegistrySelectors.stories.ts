import './HaActionSelector.js';
import './HaAreaSelector.js';
import './HaDeviceSelector.js';
import './HaFloorSelector.js';
import './HaLabelSelector.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import {
    host,
    shadow,
    shadowAll,
    type UserEvent,
} from '../../test-helpers/play.js';
import type { HaRegistrySelector } from './HaRegistrySelector.js';

function installHome() {
    const fake = installFakeHaDataSource();
    fake.set('demo', 'floors', [
        { floor_id: 'ground', name: 'Ground floor' },
        { floor_id: 'upstairs', name: 'Upstairs' },
    ]);
    fake.set('demo', 'areas', [
        { area_id: 'kitchen', name: 'Kitchen', floor_id: 'ground' },
        { area_id: 'bedroom', name: 'Bedroom', floor_id: 'upstairs' },
    ]);
    fake.set('demo', 'devices', [
        { id: '4f1c2a', name: 'Ceiling light', area_id: 'kitchen' },
        { id: '9b7e03', name: 'Smart plug', name_by_user: 'Kettle' },
    ]);
    fake.set('demo', 'labels', [
        { label_id: 'night', name: 'Night mode' },
        { label_id: 'heating', name: 'Heating' },
    ]);
    fake.set('demo', 'services', {
        light: {
            turn_on: { description: 'Turns on one or more lights.' },
            turn_off: { description: 'Turns off one or more lights.' },
        },
        cover: { open_cover: { description: 'Opens a cover.' } },
    });
    return fake;
}

/** The open picker's rows as `[label, description]`. */
const rows = (el: HaRegistrySelector) =>
    shadowAll(el, '[role="option"]').map((option) => {
        const description = option.querySelector('.nrwc-description');
        const text = option.textContent ?? '';
        return [
            text.slice(0, text.lastIndexOf(description?.textContent ?? '')),
            description?.textContent,
        ].map((part) => part?.trim());
    });

async function open(userEvent: UserEvent, el: HaRegistrySelector) {
    await userEvent.click(shadow<HTMLButtonElement>(el, '#control'));
    await waitFor(() =>
        expect(el.shadowRoot?.activeElement).toBe(shadow(el, '.search input')),
    );
}

const meta: Meta = {
    title: 'Home Assistant/Registry selectors',
    tags: ['autodocs'],
    loaders: [() => ({ fake: installHome() })],
    args: { onValueChanged: fn() },
};

export default meta;
type Story = StoryObj;

export const Devices: Story = {
    name: 'Devices, described by their area',
    render: (args) => html`
        <ha-ws-device-selector
            label="Device"
            server-id="demo"
            @value-changed=${(e: CustomEvent<{ value: unknown }>) =>
                args.onValueChanged(e.detail.value)}
        ></ha-ws-device-selector>
    `,
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host<HaRegistrySelector>(
            canvasElement,
            'ha-ws-device-selector',
        );
        await open(userEvent, el);
        await waitFor(() =>
            expect(rows(el)).toEqual([
                ['Ceiling light', 'Kitchen'],
                ['Kettle', undefined],
            ]),
        );
        await userEvent.keyboard('kitchen{Enter}');
        await waitFor(() => expect(el.value).toBe('4f1c2a'));
        await expect(args.onValueChanged).toHaveBeenCalledExactlyOnceWith(
            '4f1c2a',
        );
        await expect(shadow(el, '#control .name')).toHaveTextContent(
            'Ceiling light',
        );
    },
};

/** A child device is in its parent's area. Without one, the hub is named. */
export const ChildAndHubDevices: Story = {
    render: () => {
        const fake = installHome();
        fake.set('demo', 'devices', [
            { id: 'strip', name: 'Power strip', area_id: 'kitchen' },
            { id: 'outlet', name: 'Outlet', parent_device_id: 'strip' },
            { id: 'bulb', name: 'Bulb', via_device_id: 'strip' },
        ]);
        return html`<ha-ws-device-selector
            label="Device"
            server-id="demo"
        ></ha-ws-device-selector>`;
    },
    play: async ({ canvasElement, userEvent }) => {
        const el = host<HaRegistrySelector>(
            canvasElement,
            'ha-ws-device-selector',
        );
        await open(userEvent, el);
        await waitFor(() =>
            expect(rows(el)).toEqual([
                ['Bulb', 'Kitchen › Power strip'],
                ['Outlet', 'Kitchen'],
                ['Power strip', 'Kitchen'],
            ]),
        );
    },
};

export const Areas: Story = {
    name: 'Areas, several at once',
    render: (args) => html`
        <ha-ws-area-selector
            label="Areas"
            server-id="demo"
            multiple
            .value=${['kitchen', 'garage']}
            @value-changed=${(e: CustomEvent<{ value: unknown }>) =>
                args.onValueChanged(e.detail.value)}
        ></ha-ws-area-selector>
    `,
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host<HaRegistrySelector>(
            canvasElement,
            'ha-ws-area-selector',
        );
        await expect(shadow(el, '.not-found')).toHaveTextContent(
            'not found on this server',
        );
        await open(userEvent, el);
        await userEvent.keyboard('bed{Enter}');
        await waitFor(() =>
            expect(el.value).toEqual(['kitchen', 'garage', 'bedroom']),
        );
        await expect(args.onValueChanged).toHaveBeenCalledExactlyOnceWith([
            'kitchen',
            'garage',
            'bedroom',
        ]);
        await expect(
            shadowAll(el, '.entry .name').map((chip) => chip.textContent),
        ).toEqual(['Kitchen', 'garage', 'Bedroom']);
    },
};

export const Floors: Story = {
    render: () => html`
        <ha-ws-floor-selector
            label="Floor"
            server-id="demo"
            value="upstairs"
        ></ha-ws-floor-selector>
    `,
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-floor-selector');
        await expect(shadow(el, '#control .name')).toHaveTextContent(
            'Upstairs',
        );
        await expect(el.shadowRoot!.querySelector('.detail')).toBeNull();
    },
};

export const Labels: Story = {
    render: (args) => html`
        <ha-ws-label-selector
            label="Label"
            server-id="demo"
            @value-changed=${(e: CustomEvent<{ value: unknown }>) =>
                args.onValueChanged(e.detail.value)}
        ></ha-ws-label-selector>
    `,
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host<HaRegistrySelector>(
            canvasElement,
            'ha-ws-label-selector',
        );
        await open(userEvent, el);
        await userEvent.keyboard('night{Enter}');
        await waitFor(() => expect(el.value).toBe('night'));
        await expect(args.onValueChanged).toHaveBeenCalledExactlyOnceWith(
            'night',
        );
        await expect(shadow(el, '#control .name')).toHaveTextContent(
            'Night mode',
        );
    },
};

export const Actions: Story = {
    name: 'Actions, searched by description',
    render: (args) => html`
        <ha-ws-action-selector
            label="Action"
            server-id="demo"
            @value-changed=${(e: CustomEvent<{ value: unknown }>) =>
                args.onValueChanged(e.detail.value)}
        ></ha-ws-action-selector>
    `,
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host<HaRegistrySelector>(
            canvasElement,
            'ha-ws-action-selector',
        );
        await open(userEvent, el);
        await userEvent.keyboard('opens{Enter}');
        await waitFor(() => expect(el.value).toBe('cover.open_cover'));
        await expect(args.onValueChanged).toHaveBeenCalledExactlyOnceWith(
            'cover.open_cover',
        );
        await expect(shadow(el, '#control .name')).toHaveTextContent(
            'cover.open_cover',
        );
    },
};

export const AllowedIds: Story = {
    name: 'Offers only the allowed ids',
    render: () => html`
        <ha-ws-area-selector
            label="Area"
            server-id="demo"
            value="kitchen"
            .allowedIds=${['bedroom']}
        ></ha-ws-area-selector>
    `,
    play: async ({ canvasElement, userEvent }) => {
        const el = host<HaRegistrySelector>(
            canvasElement,
            'ha-ws-area-selector',
        );
        // a value outside them stays, and is not "not found"
        await expect(shadow(el, '#control .name')).toHaveTextContent('Kitchen');
        await expect(el.shadowRoot!.querySelector('.not-found')).toBeNull();
        await open(userEvent, el);
        await waitFor(() =>
            expect(rows(el)).toEqual([['Bedroom', 'Upstairs']]),
        );
    },
};

export const Clearable: Story = {
    render: (args) => html`
        <ha-ws-action-selector
            label="Action"
            server-id="demo"
            value="light.turn_on"
            clearable
            @value-changed=${(e: CustomEvent<{ value: unknown }>) =>
                args.onValueChanged(e.detail.value)}
        ></ha-ws-action-selector>
    `,
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host<HaRegistrySelector>(
            canvasElement,
            'ha-ws-action-selector',
        );
        const clear = shadow<HTMLButtonElement>(el, '.clear');
        await userEvent.click(clear);
        await waitFor(() => expect(clear).toBeDisabled());
        await expect(el.value).toBe('');
        await expect(args.onValueChanged).toHaveBeenCalledExactlyOnceWith('');
        await expect(el.shadowRoot!.activeElement).toBe(shadow(el, '#control'));
    },
};

export const NoData: Story = {
    name: 'No data from the server',
    render: () => html`
        <ha-ws-area-selector
            label="Area"
            server-id="not-deployed"
        ></ha-ws-area-selector>
    `,
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-area-selector');
        await expect(el.shadowRoot!.querySelector('.status')).toBeNull();
    },
};
