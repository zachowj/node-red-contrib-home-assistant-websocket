import './HaEntityList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, shadow, shadowAll } from '../../test-helpers/play.js';
import type { HaEntityList } from './HaEntityList.js';

interface Args {
    value: string[];
    domain: string;
    required: boolean;
    onChange?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Entity list',
    args: {
        value: ['light.kitchen'],
        domain: '',
        required: false,
        onChange: fn(),
    },
    beforeEach: () => {
        installFakeHaDataSource();
    },
    render: (args) =>
        html`<ha-ws-entity-list
            label="Entities"
            item-label="Entity"
            domain=${args.domain}
            .required=${args.required}
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-entity-list>`,
};
export default meta;

type Story = StoryObj<Args>;

const list = (canvasElement: HTMLElement) =>
    host<HaEntityList>(canvasElement, 'ha-ws-entity-list');

export const Entities: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);

        await userEvent.click(shadow(el, '.add'));
        await expect(args.onChange).toHaveBeenLastCalledWith([
            'light.kitchen',
            '',
        ]);
        await el.updateComplete;
        await expect(shadowAll(el, 'ha-ws-entity-selector')).toHaveLength(2);
    },
};

export const RequiredAndEmpty: Story = {
    args: { value: [], required: true },
    play: async ({ canvasElement }) => {
        const el = list(canvasElement);
        await el.updateComplete;
        await expect(shadow(el, '#error').textContent?.trim()).toBe('Required');
    },
};
