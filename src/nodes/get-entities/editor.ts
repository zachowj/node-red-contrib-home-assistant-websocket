import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import {
    GET_ENTITIES_VALUE_TYPES,
    getEntitiesConditionTypes,
    type HaConditionsEditor,
} from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import type { ConditionGroup } from '../../common/conditions/types';
import { NodeType, TypedInputTypes } from '../../const';
import { element, findField } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import { conditionsDefault } from '../../editor/node-conditions';
import { OutputType } from './const';

interface GetEntitiesEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    conditions: ConditionGroup;
    outputType: OutputType;
    outputEmptyResults: boolean;
    outputLocationType: string;
    outputLocation: string;
    outputResultsCount: number;
    upgradeNotices: string[];

    // deprecated
    rules: undefined;
    output_type: undefined;
    output_empty_results: undefined;
    output_location_type: undefined;
    output_location: undefined;
    output_results_count: undefined;
}

const GetEntitiesEditor: EditorNodeDef<GetEntitiesEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'ha-get-entities.svg',
    paletteLabel: () => i18n('ha-get-entities.node.name'),
    label: function () {
        return this.name || i18n('ha-get-entities.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.GetEntities) },
        upgradeNotices: { value: [] },
        conditions: conditionsDefault(getEntitiesConditionTypes),
        outputType: { value: OutputType.Array },
        outputEmptyResults: { value: false },
        outputLocationType: { value: TypedInputTypes.Message },
        outputLocation: { value: 'payload' },
        outputResultsCount: {
            value: 1,
            validate: function (v) {
                if (findField('outputType')?.value === OutputType.Random) {
                    return Number.isInteger(Number(v));
                }
                return true;
            },
        },

        // deprecated
        rules: { value: undefined },
        output_type: { value: undefined },
        output_empty_results: { value: undefined },
        output_location_type: { value: undefined },
        output_location: { value: undefined },
        output_results_count: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const conditions = element<HaConditionsEditor>(
            'get-entities-conditions',
        );
        conditions.conditionTypes = getEntitiesConditionTypes();
        conditions.valueTypes = GET_ENTITIES_VALUE_TYPES;
        conditions.conditions = this.conditions;
    },
    oneditsave: function () {
        this.conditions = element<HaConditionsEditor>('get-entities-conditions')
            .value as ConditionGroup;
    },
};

export default GetEntitiesEditor;
