import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorWidgetTypedInputType } from 'node-red';

import { NodeType } from '../../const';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import { HassExposedConfig, HassNodeProperties } from '../../editor/types';

interface EntityAttribute {
    property: string;
    value: string;
    valueType: string;
}

type WidgetTypedInputType = EditorWidgetTypedInputType | 'none';

export interface EntityEditorNodeProperties extends HassNodeProperties {
    entityType: string;
    config: HassExposedConfig[];

    // sensor binary_sensor
    state: string;
    stateType: WidgetTypedInputType;
    attributes: EntityAttribute[];
    resend: boolean;
    outputLocation: string;
    outputLocationType: WidgetTypedInputType;
    inputOverride: string;
    // switch
    outputOnStateChange: null;
    outputPayload: null;
    outputPayloadType: null;
}

const EntityEditor: EditorNodeDef<EntityEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantDeprecated,
    color: NodeColor.Deprecated,
    inputs: 1,
    outputs: 1,
    // @ts-ignore - DefinitelyTyped is wrong icon can be a function
    icon: function (this: NodeInstance<EntityEditorNodeProperties>): string {
        return this?.entityType === 'switch'
            ? 'ha-entity-switch.svg'
            : 'font-awesome/fa-genderless';
    },
    align: 'right',
    paletteLabel: () => i18n('ha-entity.node.name'),
    label: function () {
        return (
            this.name ||
            i18n('ha-entity.node.default_name', {
                entityType: String(this.entityType),
            })
        );
    },
    labelStyle: function () {
        return this.name ? 'node_label_italic' : '';
    },
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Entity) },
        debugenabled: { value: false },
        outputs: { value: 1 },
        entityType: { value: 'sensor' },
        config: {
            value: [
                { property: 'name', value: '' },
                { property: 'device_class', value: '' },
                { property: 'icon', value: '' },
                { property: 'unit_of_measurement', value: '' },
                { property: 'state_class', value: '' },
                { property: 'last_reset', value: '' },
            ],
        },
        // sensor binary_sensor
        state: { value: 'payload' },
        stateType: { value: 'msg' },
        attributes: { value: [] },
        resend: { value: true },
        outputLocation: { value: 'payload' },
        outputLocationType: { value: 'none' },
        inputOverride: { value: 'allow' },
        // switch
        outputOnStateChange: { value: null },
        outputPayload: { value: null },
        outputPayloadType: { value: null },
    },
    // `ha.setup` converts the node. All these `defaults` have to stay:
    // Node-RED drops undeclared properties, which the conversion reads
    oneditprepare: function () {
        ha.setup(this);
    },
};

export default EntityEditor;
