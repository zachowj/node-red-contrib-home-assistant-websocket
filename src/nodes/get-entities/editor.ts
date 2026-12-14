import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { NRNumberField } from '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { PropertySelectorType } from '../../common/const';
import { ComparatorType, NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputType } from './const';
import { setupRules } from './editor/rules';
import { Rule } from './types';

declare const RED: EditorRED;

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
    paletteLabel: 'get entities',
    label: function () {
        return this.name || 'get entities';
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: RED.settings.get('haGetEntitiesVersion', 0) },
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
                if ($('#node-input-outputType').val() === OutputType.Random) {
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
        let serverId = '';
        haServer.init(this, '#node-input-server', (id) => {
            serverId = id;
            rules.requestUpdate();
        });
        serverId = haServer.getSelectedServerId();
        setupRules(rules, this.rules ?? [], () => serverId);

        const locationRow = element<NRCompoundField>('output_location');
        locationRow.label = i18n('ha-get-entities.label.output_location');
        const location = element<NRTypedInput>('node-input-outputLocation');
        location.label = locationRow.label;
        location.types = [
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ];
        element<NRNumberField>('node-input-outputResultsCount').label = i18n(
            'ha-get-entities.label.max_results',
        );

        $('#node-input-outputType')
            .on('change', function () {
                $('.output-option').hide();
                switch ($(this).val() as string) {
                    case OutputType.Array:
                        $('#output_empty_results').show();
                        $('#output_location').show();
                        break;
                    case OutputType.Count:
                        $('#output_location').show();
                        break;
                    case OutputType.Random:
                        $('#node-input-outputResultsCount').show();
                        $('#output_location').show();
                        break;
                    case OutputType.Split:
                    default:
                        break;
                }
            })
            .trigger('change');

        insertSocialBar('get-entities');
    },
    oneditsave: function () {
        this.rules = element<NREditableList<Rule>>('conditions-list').value;
    },
};

export default GetEntitiesEditor;
