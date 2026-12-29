import './HaStateConstraintList.js';

import type { Constraint } from '@ha-websocket/migrations';
import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, pick, shadow, shadowAll } from '../../test-helpers/play.js';
import type { HaStateConstraintList } from './HaStateConstraintList.js';

interface Args {
    value: Constraint[];
    onChange?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/State constraint list',
    args: { value: [], onChange: fn() },
    render: (args) =>
        html`<ha-ws-state-constraint-list
            label="Conditions"
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-state-constraint-list>`,
};
export default meta;

type Story = StoryObj<Args>;

const list = (canvasElement: HTMLElement) =>
    host<HaStateConstraintList>(canvasElement, 'ha-ws-state-constraint-list');

export const Empty: Story = {};

export const AddedCondition: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);
        await el.updateComplete;

        await userEvent.click(shadow(el, '.add'));
        await el.updateComplete;
        const [target] = shadowAll<HTMLElementTagNameMap['ha-ws-select']>(
            el,
            'ha-ws-select',
        );
        await pick(userEvent, target, 'entity_id');

        await expect(args.onChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ targetType: 'entity_id' }),
        ]);
    },
};
