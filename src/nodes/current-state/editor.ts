import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { HaEntitySelector } from '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import {
    ComparatorType,
    EntityStateCastType,
    NodeType,
    TypedInputTypes,
} from '../../const';
import * as ifState from '../../editor/components/ifstate';
import * as haOutputs from '../../editor/components/output-properties';
import {
    DeprecatedSettingType,
    renderDeprecatedSettings,
} from '../../editor/deprecated_settings';
import { element } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';

interface CurrentStateEditorNodeProperties extends HassNodeProperties {
    halt_if: string;
    halt_if_type: string;
    halt_if_compare: string;
    entity_id: string;
    state_type: string;
    blockInputOverrides: boolean;
    outputProperties: OutputProperty[];
    for: string;
    forType: string;
    forUnits: string;

    // deprecated but needed in config for old imports to work
    override_topic: boolean;
    state_location: string;
    override_payload: string;
    entity_location: string;
    override_data: string;
}

const CurrentStateEditor: EditorNodeDef<CurrentStateEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    outputLabels: function (index) {
        if (this.halt_if) {
            if (index === 0) return "'If State' is true";
            if (index === 1) return "'If State' is false";
        }
    },
    icon: 'ha-current-state.svg',
    paletteLabel: 'current state',
    label: function () {
        return this.name || `current_state: ${this.entity_id}`;
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.CurrentState) },
        outputs: { value: 1 },
        halt_if: { value: '' },
        halt_if_type: { value: TypedInputTypes.String },
        halt_if_compare: { value: ComparatorType.Is },
        entity_id: { value: '' },
        state_type: { value: TypedInputTypes.String },
        blockInputOverrides: { value: true },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: TypedInputTypes.Message,
                    value: EntityStateCastType.String,
                    valueType: 'entityState',
                },
            ],
            validate: haOutputs.validate,
        },
        for: { value: '0' },
        forType: { value: 'num' },
        forUnits: { value: 'minutes' },

        // deprecated but needed in config for old imports to work
        override_topic: { value: false },
        state_location: { value: 'payload' },
        override_payload: { value: 'msg' }, // state location type
        entity_location: { value: 'data' },
        override_data: { value: 'msg' }, // entity location types
    },
    oneditprepare: function () {
        ha.setup(this);
        const entity = element<HaEntitySelector>('node-input-entity_id');
        haServer.init(this, '#node-input-server', (serverId) => {
            entity.serverId = serverId;
        });
        entity.serverId = haServer.getSelectedServerId();
        entity.label = i18n('api-current-state.label.entity_id');

        ifState.init(
            '#node-input-halt_if',
            '#node-input-halt_if_type',
            '#node-input-halt_if_compare',
            'currentState',
        );

        $('#node-input-halt_if_compare').on(
            'change',
            function (this: HTMLSelectElement) {
                const show = [
                    'is',
                    'is_not',
                    'includes',
                    'does_not_include',
                ].includes(this.value);
                $('#for-row').toggle(show);
            },
        );

        const forRow = element<NRCompoundField>('for-row');
        forRow.label = i18n('api-current-state.label.for');
        const forInput = element<NRTypedInput>('node-input-for');
        forInput.types = [
            TypedInputTypes.Number,
            TypedInputTypes.JSONata,
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ];
        forInput.label = forRow.label;

        setOutputProperties('current-state-outputs', this.outputProperties, [
            'entity',
            'entityId',
            'entityState',
            'timeSinceChangedMs',
        ]);

        insertSocialBar('current-state');
        renderDeprecatedSettings(this, [DeprecatedSettingType.StateType]);
    },
    oneditsave: function () {
        const useIfState =
            $('#node-input-halt_if').val() !== '' ||
            $('#node-input-halt_if_type').val() === 'habool';
        const outputs = useIfState ? 2 : 1;
        $('#node-input-outputs').val(outputs);
        this.outputProperties = getOutputProperties('current-state-outputs');
    },
};

export default CurrentStateEditor;
