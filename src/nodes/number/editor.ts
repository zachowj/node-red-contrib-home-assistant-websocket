import { EditorNodeDef, EditorNodeInstance, EditorRED } from 'node-red';

import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    EntityType,
    NodeType,
    TypedInputTypes,
    ValueIntegrationMode,
} from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { insertSocialBar } from '../../editor/socialbar';
import {
    HassNodeProperties,
    HATypedInputTypeOptions,
    OutputProperty,
} from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

declare const RED: EditorRED;

const availableTypes: HATypedInputTypeOptions = [
    'msg',
    'flow',
    'global',
    'bool',
    'jsonata',
];

interface NumberEditorNodeProperties extends HassNodeProperties {
    available: string;
    availableType: string;
    entityConfig: any;
    mode: ValueIntegrationMode;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

const NumberEditor: EditorNodeDef<NumberEditorNodeProperties> = {
    category: NodeCategory.HomeAssistantEntities,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 1,
    icon: 'font-awesome/fa-hashtag',
    align: 'left',
    paletteLabel: 'number',
    label: function () {
        return this.name || 'number';
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        version: { value: RED.settings.get('haNumberVersion', 0) },
        debugenabled: { value: false },
        inputs: { value: 0 },
        outputs: { value: 1 },
        entityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-expect-error - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Number,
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
                this: EditorNodeInstance<NumberEditorNodeProperties>,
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
            validate: haOutputs.validate,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        exposeNode.init(this);

        saveEntityType(EntityType.Number);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        $('#node-input-mode').on('change', function (this: HTMLSelectElement) {
            $('#node-input-value')
                .parent()
                .toggle(this.value === ValueIntegrationMode.Set);
            $('#available-row').toggle(this.value === ValueIntegrationMode.Set);
            $('#node-input-inputs').val(
                this.value === ValueIntegrationMode.Listen ? 0 : 1,
            );
        });

        $('#node-input-value').typedInput({
            types: [
                TypedInputTypes.Message,
                TypedInputTypes.Flow,
                TypedInputTypes.Global,
                TypedInputTypes.JSONata,
                TypedInputTypes.Number,
            ],
            typeField: '#node-input-valueType',
            // @ts-expect-error - DefinitelyTyped is wrong typedInput can take a object as a parameter
            type: this.valueType,
        });
        $('#node-input-available').typedInput({
            types: availableTypes,
            typeField: '#node-input-availableType',
            // @ts-expect-error - DefinitelyTyped is wrong typedInput can take a object as a parameter
            type: this.availableType,
        });
        exposeNode.setupAvailableCompanionWarning(
            COMPANION_MIN_VERSION_INPUT_ENTITY,
        );

        haOutputs.createOutputs(this.outputProperties, {
            extraTypes: [TypedInputTypes.Value, TypedInputTypes.PreviousValue],
        });

        insertSocialBar('number');
    },
    oneditsave: function () {
        this.outputProperties = haOutputs.getOutputs();
    },
};

export default NumberEditor;
