import './HaStringList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, retype, shadow, shadowAll } from '../../test-helpers/play.js';
import type { HaStringList } from './HaStringList.js';

interface Args {
    value: string[];
    required: boolean;
    onChange?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/String list',
    args: { value: ['yes', 'on'], required: false, onChange: fn() },
    render: (args) =>
        html`<ha-ws-string-list
            label="Sentences"
            item-label="Sentence"
            .required=${args.required}
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-string-list>`,
};
export default meta;

type Story = StoryObj<Args>;

const list = (canvasElement: HTMLElement) =>
    host<HaStringList>(canvasElement, 'ha-ws-string-list');

export const Strings: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);

        await userEvent.click(shadow(el, '.add'));
        await el.updateComplete;
        await retype(
            userEvent,
            shadowAll<HTMLInputElement>(el, 'input')[2],
            'home',
        );
        await expect(args.onChange).toHaveBeenLastCalledWith([
            'yes',
            'on',
            'home',
        ]);
    },
};

export const RequiredAndEmpty: Story = {
    args: { value: [''], required: true },
    play: async ({ canvasElement }) => {
        const el = list(canvasElement);
        await el.updateComplete;
        await expect(shadow(el, '#error').textContent?.trim()).toBe('Required');
    },
};
