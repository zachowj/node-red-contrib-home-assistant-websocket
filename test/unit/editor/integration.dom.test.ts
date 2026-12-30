// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HassNodeProperties } from '../../../src/editor/types';

let integration: typeof import('../../../src/editor/integration');

const configNodes: Record<string, { server?: string }> = {
    withServer: { server: 'server1' },
    withOtherServer: { server: 'server2' },
};

const setVersion = (serverId: string, version?: string) =>
    integration.updateIntegration(`homeassistant/integration/${serverId}`, {
        version,
    });

beforeEach(async () => {
    vi.resetModules();
    Object.assign(globalThis, {
        $: jQuery,
        RED: {
            // the message that has markup is read from its translation
            _: (id: string, args?: Record<string, string>) =>
                id.endsWith('.available_companion_alert')
                    ? `Ab <a href="${args?.url}">Version ${args?.version}+</a>: nicht <code>bool</code>.`
                    : id,
            nodes: { node: (id: string) => configNodes[id] },
        },
    });
    integration = await import('../../../src/editor/integration');
    document.body.innerHTML = '';
});

describe('available on an integration too old for it', () => {
    const tooNew = '5.0.0';

    beforeEach(() => setVersion('server1', '4.1.3'));

    const alert = () => document.getElementById('availableCompanionAlert')!;

    it.each([
        ['set', false],
        ['get', true],
        ['listen', true],
        [undefined, false],
    ])('of a closed node in %s mode is valid: %s', (mode, valid) => {
        expect(
            integration.validateAvailableCompanion(tooNew, 'x', 'msg', {
                server: 'server1',
                mode,
            } as unknown as HassNodeProperties),
        ).toBe(valid);
    });

    it("checks a closed entity node on its entity config's server", () => {
        expect(
            integration.validateAvailableCompanion(tooNew, 'x', 'msg', {
                entityConfig: 'withServer',
            } as unknown as HassNodeProperties),
        ).toBe(false);
    });

    it('is valid while the companion version is unknown', () => {
        setVersion('server1', undefined);

        expect(
            integration.validateAvailableCompanion(tooNew, 'x', 'msg', {
                server: 'server1',
            } as unknown as HassNodeProperties),
        ).toBe(true);
    });

    it('warns in the dialog only in set mode, where it is shown', () => {
        document.body.innerHTML = `
            <div id="dialog-form">
                <input id="node-input-entityConfig" value="withServer" />
                <select id="node-input-mode">
                    <option value="get"></option>
                    <option value="set" selected></option>
                </select>
                <input id="node-input-available" value="x" />
                <input id="node-input-availableType" value="msg" />
            </div>`;
        integration.setupAvailableCompanionWarning(tooNew);
        expect(alert().hidden).toBe(false);

        jQuery('#node-input-mode').val('get').trigger('change');
        expect(alert().hidden).toBe(true);

        jQuery('#node-input-mode').val('set').trigger('change');
        expect(alert().hidden).toBe(false);
    });

    it("follows the server of the dialog's selected entity config", () => {
        setVersion('server2', tooNew);
        document.body.innerHTML = `
            <div id="dialog-form">
                <select id="node-input-entityConfig">
                    <option value="withOtherServer" selected></option>
                    <option value="withServer"></option>
                </select>
                <select id="node-input-mode">
                    <option value="set" selected></option>
                </select>
                <input id="node-input-available" value="x" />
                <input id="node-input-availableType" value="msg" />
            </div>`;
        integration.setupAvailableCompanionWarning(tooNew);
        expect(alert().hidden).toBe(true);

        const entityConfig = jQuery('#node-input-entityConfig');
        entityConfig.val('withServer').trigger('change');
        expect(alert().hidden).toBe(false);

        entityConfig.val('withOtherServer').trigger('change');
        expect(alert().hidden).toBe(true);
    });

    it('shows the banner as an alert with its link', () => {
        document.body.innerHTML = `
            <div id="dialog-form">
                <input id="node-input-server" value="server1" />
                <input id="node-input-available" value="x" />
                <input id="node-input-availableType" value="msg" />
            </div>`;

        integration.setupAvailableCompanionWarning(tooNew);

        expect(alert().localName).toBe('ha-ws-alert');
        expect(alert().textContent?.replace(/\s+/g, ' ').trim()).toBe(
            'Ab Version 5.0.0+ : nicht bool.',
        );
        const [link, ...others] = alert().querySelectorAll('a');
        expect(others).toEqual([]);
        expect(link.getAttribute('href')).toBe(
            'https://github.com/zachowj/hass-node-red',
        );
        expect([link.target, link.rel]).toEqual([
            '_blank',
            'noopener noreferrer',
        ]);
    });
});
