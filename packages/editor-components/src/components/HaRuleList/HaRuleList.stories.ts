import './HaRuleList.js';

import type { Rule } from '@ha-websocket/migrations';
import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, pick, shadow, shadowAll } from '../../test-helpers/play.js';
import type { HaRuleList } from './HaRuleList.js';

interface Args {
    value: Rule[];
    onChange?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Rule list',
    args: { value: [], onChange: fn() },
    render: (args) =>
        html`<ha-ws-rule-list
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-rule-list>`,
};
export default meta;

type Story = StoryObj<Args>;

const list = (canvasElement: HTMLElement) =>
    host<HaRuleList>(canvasElement, 'ha-ws-rule-list');

export const Empty: Story = {};

export const AddedRule: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);
        await el.updateComplete;

        await userEvent.click(shadow(el, '.add'));
        await el.updateComplete;
        const [operator] = shadowAll<HTMLElementTagNameMap['ha-ws-select']>(
            el,
            'ha-ws-select',
        );
        await pick(userEvent, operator, 'lt');

        await expect(args.onChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ logic: 'lt', valueType: 'num' }),
        ]);
    },
};
