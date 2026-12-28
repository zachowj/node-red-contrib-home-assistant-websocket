// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the package's own Lit, which the root has no dependency on
import {
    render,
    type TemplateResult,
} from '../../../packages/editor-components/node_modules/lit';

// Labels that reach the screen through a variable, which the hardcoded text
// check doesn't follow

const NAMESPACE = 'node-red-contrib-home-assistant-websocket/all:';

beforeEach(() => {
    vi.resetModules();
    // every translation reads as its key
    vi.stubGlobal('RED', {
        _: (id: string) => `t(${id.replace(NAMESPACE, '')})`,
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('output value types', () => {
    it('are labelled from the locale files', async () => {
        const { outputValueTypes } =
            await import('../../../src/editor/output-value-types');

        const labels = outputValueTypes([
            'entityState',
            'timeSinceChangedMs',
            'deviceId',
        ])
            .slice(0, 4)
            .map((type) => typeof type !== 'string' && type.label);

        expect(labels).toEqual([
            't(home-assistant.label.output_value.entity_state)',
            't(home-assistant.label.output_value.time_since_changed_ms)',
            't(home-assistant.label.output_value.device_id)',
            // the name of the config object
            'config.',
        ]);
    });
});

describe('trigger state value types', () => {
    it('translate the Home Assistant State Boolean', async () => {
        const { valueTypesFor } =
            await import('../../../src/nodes/trigger-state/editor/options');

        expect(valueTypesFor('includes')).toContainEqual({
            value: 'habool',
            label: 't(trigger-state.label.ha_state_boolean)',
            hasValue: false,
        });
    });
});

describe('get entities rule operators', () => {
    it('are labelled from the locale files', async () => {
        const { setupRules } =
            await import('../../../src/nodes/get-entities/editor/rules');
        const rule = {
            condition: 'device_registry',
            property: 'name',
            logic: 'is',
            value: '',
            valueType: 'str',
        };
        const list = { value: [] as (typeof rule)[] } as any;
        setupRules(list, [rule] as any, () => '');
        const row: TemplateResult = list.renderItem(rule, 0, vi.fn());
        render(row, document.body);

        const [, operator] = document.querySelectorAll<any>('ha-ws-select');

        expect(
            operator.items.map((item: { label: string }) => item.label),
        ).toEqual([
            '==',
            '!=',
            't(editor-components.common.comparator.contains)',
            't(ha-get-entities.label.operator.does_not_contain)',
            't(editor-components.common.comparator.in)',
            't(editor-components.common.comparator.not_in)',
            't(editor-components.common.comparator.starts_with)',
            't(ha-get-entities.label.operator.is_null)',
            't(ha-get-entities.label.operator.is_not_null)',
        ]);
    });
});

describe('beta warning', () => {
    it('is translated, with its two links', async () => {
        vi.stubGlobal('RED', {
            _: (id: string, args: Record<string, string>) =>
                `${id.replace(NAMESPACE, '')} <a href="${args.discussionUrl}">b</a> <a href="${args.issuesUrl}">a</a>`,
        });
        const { default: ha } = await import('../../../src/editor/ha');

        const alert = ha.betaWarning(7);

        expect(alert.textContent).toContain('home-assistant.ui.beta_warning');
        // in the order the translation has them
        expect(
            [...alert.querySelectorAll('a')].map((a) => [
                a.getAttribute('href')?.split('websocket')[1],
                a.target,
                a.rel,
            ]),
        ).toEqual([
            ['/discussions/7', '_blank', 'noopener noreferrer'],
            ['/issues', '_blank', 'noopener noreferrer'],
        ]);
    });
});
