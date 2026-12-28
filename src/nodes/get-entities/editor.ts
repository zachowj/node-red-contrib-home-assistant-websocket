import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { PropertySelectorType } from '../../common/const';
import { ComparatorType, NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { showRowsWhen } from '../../editor/node-red/fields';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputType } from './const';
import { setupRules } from './editor/rules';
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
                const outputType = document.querySelector<NRSelectField>(
                    '#node-input-outputType',
                );
                if (outputType?.value === OutputType.Random) {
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
        const rules = element<NREditableList<Rule>>('conditions-list');
        haServer.init(this, '#node-input-server', () => rules.requestUpdate());
        setupRules(rules, this.rules, haServer.getSelectedServerId);

        const locationRow = element<NRCompoundField>('output_location');
        locationRow.label = i18n('home-assistant.common.output_location');
        const location = element<NRTypedInput>('node-input-outputLocation');
        location.label = locationRow.label;
        location.types = [
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ];

        const showForOutputTypes = (row: string, ...types: OutputType[]) =>
            showRowsWhen(row, '#node-input-outputType', (type) =>
                types.includes(type as OutputType),
            );
        showForOutputTypes('#node-input-outputEmptyResults', OutputType.Array);
        showForOutputTypes(
            '#output_location',
            OutputType.Array,
            OutputType.Count,
            OutputType.Random,
        );
        showForOutputTypes('#node-input-outputResultsCount', OutputType.Random);

        insertSocialBar('get-entities');
    },
    oneditsave: function () {
        this.rules = element<NREditableList<Rule>>('conditions-list').value;
    },
};

export default GetEntitiesEditor;
