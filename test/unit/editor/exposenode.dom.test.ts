// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NodeType } from '../../../src/const';
import type * as ExposeNode from '../../../src/editor/exposenode';
import { HassNodeProperties } from '../../../src/editor/types';

const ALERT_KEY = 'home-assistant.ui.integration_alert';

let exposeNode: typeof ExposeNode;

function setupDialog(serverId: string) {
    document.body.innerHTML = `
        <div id="dialog-form">
            <input id="node-input-server" value="${serverId}" />
        </div>`;
}

function alert() {
    return jQuery('#integrationAlert');
}

function isAlertShown() {
    return alert().length === 1 && alert().css('display') !== 'none';
}

function initWebhookNode() {
    exposeNode.init({
        type: NodeType.Webhook,
    } as unknown as HassNodeProperties);
}

function selectServer(serverId: string) {
    jQuery('#node-input-server').val(serverId).trigger('change');
}

function setIntegrationVersion(serverId: string, version?: string) {
    exposeNode.updateIntegration(`homeassistant/integration/${serverId}`, {
        version,
    });
}

describe('integration alert', () => {
    beforeEach(async () => {
        vi.resetModules();
        Object.assign(globalThis, {
            $: jQuery,
            RED: {
                _: (id: string, args?: Record<string, string>) =>
                    `${id}${args ? ` ${JSON.stringify(args)}` : ''}`,
                nodes: { node: () => undefined },
            },
        });
        exposeNode = await import('../../../src/editor/exposenode');
    });

    it('asks for a server when none is selected', () => {
        setupDialog('');

        initWebhookNode();

        expect(isAlertShown()).toBe(true);
        expect(alert().text()).toContain(`${ALERT_KEY}.no_server`);
    });

    it('says the integration is not loaded when the server reports none', () => {
        setupDialog('server1');

        initWebhookNode();

        expect(isAlertShown()).toBe(true);
        expect(alert().text()).toContain(`${ALERT_KEY}.not_loaded`);
        expect(alert().text()).not.toContain('1.6.0');
    });

    it('names the required and installed versions when the integration is outdated', () => {
        setupDialog('server1');
        setIntegrationVersion('server1', '1.5.0');

        initWebhookNode();

        expect(isAlertShown()).toBe(true);
        expect(alert().text()).toContain(`${ALERT_KEY}.outdated`);
        expect(alert().text()).toContain('"minVersion":"1.6.0"');
        expect(alert().text()).toContain('"currentVersion":"1.5.0"');
    });

    it('hides the alert when the integration is new enough', () => {
        setupDialog('server1');
        setIntegrationVersion('server1', '4.1.3');

        initWebhookNode();

        expect(isAlertShown()).toBe(false);
    });

    it('updates the message when a server is selected', () => {
        setupDialog('');
        initWebhookNode();

        selectServer('server1');

        expect(isAlertShown()).toBe(true);
        expect(alert().text()).toContain(`${ALERT_KEY}.not_loaded`);
        expect(alert().text()).not.toContain(`${ALERT_KEY}.no_server`);
    });

    it('updates the message when the integration state changes while the editor is open', () => {
        setupDialog('server1');
        initWebhookNode();

        setIntegrationVersion('server1', '1.5.0');
        expect(alert().text()).toContain(`${ALERT_KEY}.outdated`);

        setIntegrationVersion('server1', '4.1.3');
        expect(isAlertShown()).toBe(false);
    });

    it('ignores integration updates for a server the node does not use', () => {
        setupDialog('server1');
        initWebhookNode();

        setIntegrationVersion('server2', '4.1.3');

        expect(isAlertShown()).toBe(true);
        expect(alert().text()).toContain(`${ALERT_KEY}.not_loaded`);
    });
});
