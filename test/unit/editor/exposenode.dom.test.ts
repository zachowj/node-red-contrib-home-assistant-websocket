// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NodeType } from '../../../src/const';
import type * as ExposeNode from '../../../src/editor/exposenode';
import { HassNodeProperties } from '../../../src/editor/types';

const ALERT_KEY = 'home-assistant.ui.integration_alert';

let exposeNode: typeof ExposeNode;
let receiveData: (serverId: string) => void;

const configNodes: Record<string, { server?: string }> = {
    withServer: { server: 'server1' },
    withoutServer: { server: '' },
};

function setupDialog(serverId: string) {
    document.body.innerHTML = `
        <div id="dialog-form">
            <input id="node-input-server" value="${serverId}" />
        </div>`;
}

function setupEntityDialog(entityConfigId: string) {
    document.body.innerHTML = `
        <div id="dialog-form">
            <input id="node-input-entityConfig" value="${entityConfigId}" />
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

function initSensorNode(savedEntityConfig?: string) {
    exposeNode.init({
        type: NodeType.Sensor,
        entityConfig: savedEntityConfig,
    } as unknown as HassNodeProperties);
}

function selectServer(serverId: string) {
    jQuery('#node-input-server').val(serverId).trigger('change');
}

function selectEntityConfig(entityConfigId: string) {
    jQuery('#node-input-entityConfig').val(entityConfigId).trigger('change');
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
                nodes: { node: (id: string) => configNodes[id] },
            },
        });
        exposeNode = await import('../../../src/editor/exposenode');
        const { updateEntities } = await import('../../../src/editor/data');
        receiveData = (serverId) =>
            updateEntities(`homeassistant/entities/${serverId}`, {});
        for (const serverId of ['server1', 'server2']) {
            updateEntities(`homeassistant/entities/${serverId}`, {});
        }
    });

    it('leaves a server with no data to the no-data warning', () => {
        setupDialog('silent');
        initWebhookNode();
        expect(isAlertShown()).toBe(false);

        receiveData('silent');
        expect(isAlertShown()).toBe(true);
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

    it('replaces the message when "Add new" is selected for the server', () => {
        setupDialog('server1');
        initWebhookNode();

        selectServer('_ADD_');

        expect(isAlertShown()).toBe(true);
        expect(alert().text()).toContain(`${ALERT_KEY}.no_server`);
        expect(alert().text()).not.toContain(`${ALERT_KEY}.not_loaded`);
    });

    describe('entity nodes', () => {
        it('asks for an entity config when none is selected', () => {
            setupEntityDialog('');

            initSensorNode();

            expect(isAlertShown()).toBe(true);
            expect(alert().text()).toContain(`${ALERT_KEY}.no_entity_config`);
        });

        it('points at the entity config when it has no server', () => {
            setupEntityDialog('withoutServer');

            initSensorNode('withoutServer');

            expect(isAlertShown()).toBe(true);
            expect(alert().text()).toContain(
                `${ALERT_KEY}.entity_config_no_server`,
            );
        });

        it('checks the integration on the entity config server', () => {
            setupEntityDialog('withServer');
            setIntegrationVersion('server1', '4.1.3');

            initSensorNode('withServer');

            expect(isAlertShown()).toBe(false);
        });

        it('replaces the message when "Add new" is selected for the entity config', () => {
            setupEntityDialog('withServer');
            initSensorNode('withServer');
            expect(alert().text()).toContain(`${ALERT_KEY}.not_loaded`);

            selectEntityConfig('_ADD_');

            expect(isAlertShown()).toBe(true);
            expect(alert().text()).toContain(`${ALERT_KEY}.no_entity_config`);
        });
    });

    describe('available on an integration too old for it', () => {
        const tooNew = '5.0.0';

        beforeEach(() => setIntegrationVersion('server1', '4.1.3'));

        function isAvailableAlertShown() {
            return jQuery('#availableCompanionAlert').css('display') !== 'none';
        }

        it.each([
            ['set', false],
            ['get', true],
            ['listen', true],
            [undefined, false],
        ])('of a closed node in %s mode is valid: %s', (mode, valid) => {
            document.body.innerHTML = '';

            expect(
                exposeNode.validateAvailableCompanion(tooNew, 'x', 'msg', {
                    server: 'server1',
                    mode,
                } as unknown as HassNodeProperties),
            ).toBe(valid);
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
            initSensorNode('withServer');
            exposeNode.setupAvailableCompanionWarning(tooNew);
            expect(isAvailableAlertShown()).toBe(true);

            jQuery('#node-input-mode').val('get').trigger('change');
            expect(isAvailableAlertShown()).toBe(false);

            jQuery('#node-input-mode').val('set').trigger('change');
            expect(isAvailableAlertShown()).toBe(true);
        });
    });
});
