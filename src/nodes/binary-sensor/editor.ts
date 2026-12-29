import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaAttributeList/HaAttributeList';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type {
    EntityAttribute,
    HaAttributeList,
} from '@ha-websocket/editor-components/components/HaAttributeList/HaAttributeList';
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
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import {
    sensorModeDefaults,
    setupSensorModeRows,
} from '../../editor/sensor-mode-rows';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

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

const BinarySensorEditor: EditorNodeDef<BinarySensorEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'font-awesome/fa-check-circle-o',
    align: 'right',
    paletteLabel: () => i18n('ha-binary-sensor.node.name'),
    label: function () {
        return this.name || i18n('ha-binary-sensor.node.name');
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
        ...sensorModeDefaults,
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
            validate: validateOutputProperties,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        exposeNode.init(this);
        exposeNode.setupAvailableCompanionWarning(
            COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
        );
        saveEntityType(EntityType.BinarySensor);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');
        const attributes = element<HaAttributeList>('attributes');
        attributes.value = [...(this.attributes ?? [])];
        setOutputProperties(
            'binary-sensor-output-properties',
            this.outputProperties,
        );
        setupSensorModeRows('binary-sensor-output-properties');

        insertSocialBar('binary-sensor');
    },
    oneditsave: function () {
        this.attributes = element<HaAttributeList>('attributes').value;
        this.outputProperties = getOutputProperties(
            'binary-sensor-output-properties',
        );
    },
};

export default BinarySensorEditor;
