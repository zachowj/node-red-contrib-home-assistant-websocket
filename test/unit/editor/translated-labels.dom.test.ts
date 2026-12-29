// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

describe('beta warning', () => {
    it('is translated, with its two links', async () => {
        vi.stubGlobal('RED', {
            _: (id: string, args: Record<string, string>) =>
                `${id.replace(NAMESPACE, '')} <a href="${args.discussionUrl}">b</a> <a href="${args.issuesUrl}">a</a>`,
        });
        const { default: ha } = await import('../../../src/editor/ha');

        document.body.innerHTML = '<form id="dialog-form"></form>';

        ha.addBetaWarning(7);
        const alert = document.querySelector('#dialog-form > ha-ws-alert')!;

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
