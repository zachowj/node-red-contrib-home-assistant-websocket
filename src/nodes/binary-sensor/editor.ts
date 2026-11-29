import {
    EditorNodeDef,
    EditorNodeInstance,
    EditorRED,
    EditorWidgetTypedInputType,
} from 'node-red';

import {
    COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    EntityType,
    NodeType,
} from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { insertSocialBar } from '../../editor/socialbar';
import {
    HassNodeProperties,
    HATypedInputTypeOptions,
    OutputProperty,
} from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

declare const RED: EditorRED;

interface EntityAttribute {
    property: string;
    value: string;
    valueType: EditorWidgetTypedInputType;
}

interface BinarySensorEditorNodeProperties extends HassNodeProperties {
    entityConfig: any;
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
        version: { value: RED.settings.get('haBinarySensorVersion', 0) },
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
        inputOverride: { value: 'allow' },
        outputProperties: {
            value: [],
            validate: haOutputs.validate,
        },
    },
    oneditprepare: function () {
        ha.setup(this);
        haServer.init(this, '#node-input-server');
        exposeNode.init(this);
        const $inputState = $('#node-input-state');
        $inputState.typedInput({
            types: stateTypes,
            typeField: '#node-input-stateType',
            // @ts-expect-error - DefinitelyTyped is wrong typedInput can take a object as a parameter
            type: this.stateType,
        });
        const $inputAvailable = $('#node-input-available');
        $inputAvailable.typedInput({
            types: availableTypes,
            typeField: '#node-input-availableType',
            // @ts-expect-error - DefinitelyTyped is wrong typedInput can take a object as a parameter
            type: this.availableType,
        });
        exposeNode.setupAvailableCompanionWarning(
            COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
        );
        saveEntityType(EntityType.BinarySensor);

        $('#attributes')
            .editableList({
                removable: true,
                addButton: 'add attribute',
                header: $('<div>').append(
                    $.parseHTML(
                        "<div style='width:40%; display: inline-grid'>Attribute Key</div><div style='display: inline-grid'>Value</div>",
                    ),
                ),
                addItem: function (container, _, data: EntityAttribute) {
                    const $row = $('<div />').appendTo(container);
                    $('<input />', {
                        type: 'text',
                        name: 'property',
                        style: 'width: 40%;margin-right: 5px;',
                    })
                        .attr('autocomplete', 'disable')
                        .appendTo($row)
                        .val(data.property);
                    const $value = $('<input />', {
                        type: 'text',
                        name: 'value',
                        style: 'width: 55%;',
                    })
                        .appendTo($row)
                        .val(data.value);

                    $value.typedInput({
                        types: attributeTypes,
                    });
                    $value.typedInput('type', data.valueType);
                },
            })
            .editableList('addItems', this.attributes);
        haOutputs.createOutputs(this.outputProperties, {
            extraTypes: ['sentData'],
        });

        insertSocialBar('binary-sensor');
    },
    oneditsave: function () {
        this.attributes = [];

        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const self = this;
        $('#attributes')
            .editableList('items')
            .each(function () {
                const $row = $(this);
                self.attributes.push({
                    property: $row.find('input[name=property]').val() as string,
                    value: $row.find('input[name=value]').typedInput('value'),
                    valueType: $row
                        .find('input[name=value]')
                        .typedInput('type') as EditorWidgetTypedInputType,
                });
            });

        this.outputProperties = haOutputs.getOutputs();
    },
};

export default BinarySensorEditor;
