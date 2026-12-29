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

interface SensorEditorNodeProperties extends HassNodeProperties {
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

const SensorEditor: EditorNodeDef<SensorEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'font-awesome/fa-genderless',
    align: 'right',
    paletteLabel: () => i18n('ha-sensor.node.name'),
    label: function () {
        return this.name || i18n('ha-sensor.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        entityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === 'sensor',
            required: true,
        },
        version: { value: getCurrentVersion(NodeType.Sensor) },
        ...sensorModeDefaults,
        state: { value: 'payload' },
        stateType: { value: 'msg' },
        available: {
            value: 'true',
            validate: function (
                this: EditorNodeInstance<SensorEditorNodeProperties>,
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
        saveEntityType(EntityType.Sensor);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');
        const attributes = element<HaAttributeList>('attributes');
        attributes.value = [...(this.attributes ?? [])];
        setOutputProperties('sensor-output-properties', this.outputProperties);
        setupSensorModeRows('sensor-output-properties');

        insertSocialBar('sensor');
    },
    oneditsave: function () {
        this.attributes = element<HaAttributeList>('attributes').value;
        this.outputProperties = getOutputProperties('sensor-output-properties');
    },
};

export default SensorEditor;
