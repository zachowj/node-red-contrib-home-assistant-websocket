import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { html } from '@ha-websocket/editor-components/template';
import { getCurrentVersion } from '@ha-websocket/migrations';
import {
    EditorNodeDef,
    EditorNodeInstance,
    EditorWidgetTypedInputType,
} from 'node-red';

import {
    COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    EntityType,
    NodeType,
    ValueIntegrationMode,
} from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { setupSensorModeRows } from '../../editor/sensor-mode-rows';
import { insertSocialBar } from '../../editor/socialbar';
import {
    HassNodeProperties,
    HATypedInputTypeOptions,
    OutputProperty,
} from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

interface EntityAttribute {
    property: string;
    value: string;
    valueType: EditorWidgetTypedInputType;
}

interface BinarySensorEditorNodeProperties extends HassNodeProperties {
    entityConfig: any;
    mode: ValueIntegrationMode;
    exposeAsEntityConfig: string;
    state: string;
    stateType: EditorWidgetTypedInputType;
    available: string;
    availableType: EditorWidgetTypedInputType;
    attributes: EntityAttribute[];
    inputOverride: string;
    outputProperties: OutputProperty[];
}

const stateTypes: HATypedInputTypeOptions = [
    'msg',
    'flow',
    'global',
    'jsonata',
    'str',
    'num',
    'bool',
];

const availableTypes: HATypedInputTypeOptions = [
    'msg',
    'flow',
    'global',
    'bool',
    'jsonata',
];

const attributeTypes: HATypedInputTypeOptions = [
    'str',
    'num',
    'bool',
    'date',
    'jsonata',
    'msg',
    'flow',
    'global',
];

const BinarySensorEditor: EditorNodeDef<BinarySensorEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'font-awesome/fa-check-circle-o',
    align: 'right',
    paletteLabel: 'binary sensor',
    label: function () {
        return this.name || 'binary sensor';
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        entityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === 'binary_sensor',
            required: true,
        },
        version: { value: getCurrentVersion(NodeType.BinarySensor) },
        inputs: { value: 1 },
        outputs: { value: 1 },
        mode: { value: ValueIntegrationMode.Set },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        state: { value: 'payload' },
        stateType: { value: 'msg' },
        available: {
            value: 'true',
            validate: function (
                this: EditorNodeInstance<BinarySensorEditorNodeProperties>,
                v: string,
            ) {
                return exposeNode.validateAvailableCompanion(
                    COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
                    v,
                    this.availableType,
                    this,
                );
            },
        },
        availableType: { value: 'bool' },
        attributes: { value: [] },
        inputOverride: { value: 'block' },
        outputProperties: {
            value: [],
            validate: haOutputs.validate,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        haServer.init(this, '#node-input-server');
        exposeNode.init(this);
        const stateRow = element<NRCompoundField>('binary-sensor-state-row');
        stateRow.label = i18n('ha-binary-sensor.label.state');
        const state = element<NRTypedInput>('node-input-state');
        state.types = stateTypes as NRTypedInput['types'];
        state.label = stateRow.label;

        const availableRow = element<NRCompoundField>(
            'binary-sensor-available-row',
        );
        availableRow.label = i18n('ha-binary-sensor.label.available');
        const available = element<NRTypedInput>('node-input-available');
        available.types = availableTypes as NRTypedInput['types'];
        available.label = availableRow.label;
        exposeNode.setupAvailableCompanionWarning(
            COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
        );
        saveEntityType(EntityType.BinarySensor);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');
        const attributes =
            element<NREditableList<EntityAttribute>>('attributes');
        attributes.label = i18n('ha-binary-sensor.label.attribute_key');
        attributes.createItem = () => ({
            property: '',
            value: '',
            valueType: 'str',
        });
        attributes.renderItem = (item, _index, update) => html`
            <input
                type="text"
                aria-label=${i18n('ha-binary-sensor.label.attribute_key')}
                autocomplete="off"
                .value=${item.property}
                @input=${(e: InputEvent) =>
                    update({
                        ...item,
                        property: (e.currentTarget as HTMLInputElement).value,
                    })}
            />
            <ha-ws-typed-input
                label=${i18n('ha-binary-sensor.label.attribute_value')}
                style="flex: 1"
                .types=${attributeTypes}
                .value=${item.value}
                .type=${item.valueType}
                @value-changed=${(
                    e: CustomEvent<{
                        type: EditorWidgetTypedInputType;
                        value: string;
                    }>,
                ) =>
                    update({
                        ...item,
                        value: e.detail.value,
                        valueType: e.detail.type,
                    })}
            ></ha-ws-typed-input>
        `;
        attributes.value = [...(this.attributes ?? [])];
        setOutputProperties(
            'binary-sensor-output-properties',
            this.outputProperties,
        );
        setupSensorModeRows('binary-sensor-output-properties');

        insertSocialBar('binary-sensor');
    },
    oneditsave: function () {
        this.attributes =
            element<NREditableList<EntityAttribute>>('attributes').value;
        this.outputProperties = getOutputProperties(
            'binary-sensor-output-properties',
        );
    },
};

export default BinarySensorEditor;
