import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';

import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeInstance } from 'node-red';

import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    EntityType,
    NodeType,
    TypedInputTypes,
    ValueIntegrationMode,
} from '../../const';
import { setupEntityValueRows } from '../../editor/entity-value-rows';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

interface TimeEntityEditorNodeProperties extends HassNodeProperties {
    available: string;
    availableType: string;
    entityConfig: any;
    mode: ValueIntegrationMode;
    value: string;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

const TimeEntityEditor: EditorNodeDef<TimeEntityEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 1,
    icon: 'font-awesome/fa-clock-o',
    align: 'left',
    paletteLabel: () => i18n('ha-time-entity.node.name'),
    label: function () {
        return this.name || i18n('ha-time-entity.node.default_name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        version: { value: getCurrentVersion(NodeType.TimeEntity) },
        debugenabled: { value: false },
        inputs: { value: 0 },
        outputs: { value: 1 },
        entityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-expect-error - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === 'time',
            required: true,
        },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        mode: { value: ValueIntegrationMode.Listen },
        value: { value: 'payload' },
        valueType: { value: TypedInputTypes.Message },
        available: {
            value: 'true',
            validate: function (
                this: EditorNodeInstance<TimeEntityEditorNodeProperties>,
                v: string,
            ) {
                return exposeNode.validateAvailableCompanion(
                    COMPANION_MIN_VERSION_INPUT_ENTITY,
                    v,
                    this.availableType,
                    this,
                );
            },
        },
        availableType: { value: 'bool' },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: TypedInputTypes.Value,
                },
                {
                    property: 'previousValue',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: TypedInputTypes.PreviousValue,
                },
            ],
            validate: validateOutputProperties,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        exposeNode.init(this);

        saveEntityType(EntityType.Time);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        setupEntityValueRows({
            valueLabel: i18n('editor-components.common.value'),
            availableLabel: i18n('home-assistant.common.available'),
            literalType: TypedInputTypes.String,
        });

        setOutputProperties('entity-outputs', this.outputProperties, [
            TypedInputTypes.Value,
            TypedInputTypes.PreviousValue,
        ]);

        insertSocialBar('time-entity');
    },
    oneditsave: function () {
        this.outputProperties = getOutputProperties('entity-outputs');
    },
};

export default TimeEntityEditor;
