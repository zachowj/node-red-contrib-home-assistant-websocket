import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaEntityConfigForm/HaEntityConfigForm';

import type { EntityConfigEntry } from '@ha-websocket/editor-components/components/HaEntityConfigForm/HaEntityConfigForm';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { NodeType } from '../../../const';
import { element, findConfigField } from '../../../editor/element';
import { setEntityType } from '../../../editor/entityType';
import ha, { NodeCategory } from '../../../editor/ha';
import { followFields } from '../../../editor/node-red/fields';
import { adminGet } from '../../../editor/node-red/requests';
import { configLabel, entityTypeRule, isValidHaConfig } from './editorRules';

declare const RED: EditorRED;

interface EntityConfigEditorNodeProperties extends EditorNodeProperties {
    version: number;
    server: string;
    deviceConfig: string;
    entityType: string;
    haConfig: EntityConfigEntry[];
    resend: boolean;
    persistConfig: boolean;
    debugEnabled: boolean;
}

const FORM_ID = 'ha-entity-config-form';

const form = () =>
    element<HTMLElementTagNameMap['ha-ws-entity-config-form']>(FORM_ID);

/** The values update-config has changed since the config was saved. */
function showRuntimeValues(nodeId: string) {
    // taken now: a late answer mustn't land in another config's dialog
    const target = form();
    adminGet<Record<string, unknown> | null>(
        `homeassistant/runtimeConfig/${nodeId}`,
    )
        .then((config) => {
            target.runtimeValues = config ?? {};
        })
        // the form is complete without them
        .catch(() => {});
}

const EntityConfigEditor: EditorNodeDef<EntityConfigEditorNodeProperties> = {
    category: NodeCategory.Config,
    defaults: {
        server: {
            value: '',
            type: NodeType.Server,
            required: true,
        },
        deviceConfig: {
            value: '',
            type: NodeType.DeviceConfig,
            required: false,
        },
        name: { value: '' },
        version: { value: getCurrentVersion(NodeType.EntityConfig) },
        entityType: {
            value: 'binary_sensor',
            required: true,
        },
        haConfig: {
            value: [],
            validate: function (v) {
                // The tray's type may not be saved yet; without a tray there
                // is only the saved one
                return isValidHaConfig(
                    v as unknown as EntityConfigEntry[],
                    findConfigField('entityType', this.id)?.value ??
                        this.entityType,
                );
            },
        },
        resend: { value: false },
        persistConfig: { value: false },
        debugEnabled: { value: false },
    },
    label: function () {
        return configLabel(this);
    },
    oneditprepare: function () {
        // before `ha.setup`, whose show/hide rules read the type
        const isTypePreset = setEntityType();
        ha.setup(this);

        if (!this.deviceConfig) {
            element<HTMLSelectElement>('node-config-input-deviceConfig').value =
                '_ADD_';
        }

        form().value = this.haConfig;
        // A new config isn't in the flow yet, so nothing has changed it
        const inFlow = !!RED.nodes.node(this.id);
        followFields<{ entityType: string }>(
            ['entityType'],
            entityTypeRule(isTypePreset || inFlow),
        );
        if (inFlow) showRuntimeValues(this.id);
    },
    oneditsave: function () {
        this.haConfig = form().value;
    },
};

export default EntityConfigEditor;
