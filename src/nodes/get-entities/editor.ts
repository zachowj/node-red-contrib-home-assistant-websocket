import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import '@ha-websocket/editor-components/components/HaRuleList/HaRuleList';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { HaRuleList } from '@ha-websocket/editor-components/components/HaRuleList/HaRuleList';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { PropertySelectorType } from '../../common/const';
import { ComparatorType, NodeType, TypedInputTypes } from '../../const';
import { element, findField } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputType } from './const';
import { Rule } from './types';

interface GetEntitiesEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    rules: Rule[];
    outputType: OutputType;
    outputEmptyResults: boolean;
    outputLocationType: string;
    outputLocation: string;
    outputResultsCount: number;

    // deprecated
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
        rules: {
            value: [
                {
                    condition: PropertySelectorType.State,
                    property: '',
                    logic: ComparatorType.Is,
                    value: '',
                    valueType: TypedInputTypes.String,
                },
            ],
        },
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
        output_type: { value: undefined },
        output_empty_results: { value: undefined },
        output_location_type: { value: undefined },
        output_location: { value: undefined },
        output_results_count: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        element<HaRuleList>('conditions-list').value = this.rules;

        insertSocialBar('get-entities');
    },
    oneditsave: function () {
        this.rules = element<HaRuleList>('conditions-list').value;
    },
};

export default GetEntitiesEditor;
