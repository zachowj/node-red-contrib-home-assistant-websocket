import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';

import clipboard from '@ha-websocket/editor-components/clipboard';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { EntityType, NodeType } from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { onFieldChange } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

declare const RED: EditorRED;

interface WebhookEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    webhookId: string;
    method_get: boolean;
    method_head: boolean;
    method_post: boolean;
    method_put: boolean;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;

    // deprecated but needed for imports
    payloadLocation: any;
    payloadLocationType: any;
    headersLocation: any;
    headersLocationType: any;
}

function generateId(length: number) {
    const possible =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

    // The webhook ID is the webhook's only secret, so it needs a CSPRNG.
    // Reject values past the largest multiple of the alphabet size to avoid
    // modulo bias.
    const limit = 256 - (256 % possible.length);
    let id = '';
    while (id.length < length) {
        for (const n of crypto.getRandomValues(new Uint8Array(length))) {
            if (n < limit && id.length < length) {
                id += possible[n % possible.length];
            }
        }
    }
    return id;
}

// Check that at least one method is enabled
function validateMethods(this: WebhookEditorNodeProperties): boolean {
    const methods = [
        'method_post',
        'method_get',
        'method_put',
        'method_head',
    ] as const;
    return methods.some((method) => this[method]);
}

const WebhookEditor: EditorNodeDef<WebhookEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    outputs: 1,
    outputLabels: '',
    icon: 'ha-webhook.svg',
    paletteLabel: () => i18n('ha-webhook.node.name'),
    label: function () {
        return this.name || i18n('ha-webhook.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Webhook) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        outputs: { value: 1 },
        webhookId: { value: generateId(32), required: true },
        method_get: { value: false, validate: validateMethods },
        method_head: { value: false, validate: validateMethods },
        method_post: { value: true, validate: validateMethods },
        method_put: { value: true, validate: validateMethods },
        outputProperties: {
            value: [
                {
                    property: 'topic',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'triggerId',
                },
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'data',
                },
            ],
            validate: validateOutputProperties,
        },

        // deprecated but needed for imports
        payloadLocation: { value: false },
        payloadLocationType: { value: false },
        headersLocation: { value: false },
        headersLocationType: { value: false },
    },
    oneditprepare: function () {
        ha.setup(this);
        haServer.init(this, '#node-input-server');
        exposeNode.init(this);
        const webhookId = element<HTMLInputElement>('node-input-webhookId');
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        element('copyId').addEventListener('click', async () => {
            const copied = await clipboard(
                `https://<ip>:<port>/api/webhook/${webhookId.value}`,
            );
            RED.notify(
                copied
                    ? i18n('ha-webhook.notification.copied')
                    : i18n('ha-webhook.notification.copy_failed'),
                copied ? 'success' : 'error',
            );
        });

        element('refresh').addEventListener('click', () => {
            webhookId.value = generateId(32);
        });

        const methods = [
            ...document.querySelectorAll<HTMLInputElement>(
                '[id^=node-input-method_]',
            ),
        ];
        for (const method of methods) {
            onFieldChange(
                method,
                () => {
                    method
                        .closest('div')
                        ?.classList.toggle(
                            'input-error',
                            !methods.some(({ checked }) => checked),
                        );
                },
                { immediate: true },
            );
        }

        setOutputProperties('webhook-outputs', this.outputProperties, [
            'receivedData',
            'headers',
            'params',
            'triggerId',
        ]);

        insertSocialBar('webhook');
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('webhook-outputs');
    },
};

export default WebhookEditor;
