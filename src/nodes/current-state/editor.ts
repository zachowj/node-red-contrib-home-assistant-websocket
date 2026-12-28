import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import {
    contextConditionType,
    type HaConditionsEditor,
} from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import type { HaEntitySelector } from '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { forApplies } from '../../common/conditions/forApplies';
import type { ConditionGroup } from '../../common/conditions/types';
import { EntityStateCastType, NodeType, TypedInputTypes } from '../../const';
import { element, show } from '../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    conditionsDefault,
    conditionsOutputLabels,
    initNodeEntityConditions,
    NODE_ENTITY_VALUE_TYPES,
    nodeEntityConditionTypes,
    saveConditions,
} from '../../editor/node-conditions';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';

interface CurrentStateEditorNodeProperties extends HassNodeProperties {
    conditions: ConditionGroup;
    entity_id: string;
    blockInputOverrides: boolean;
    outputProperties: OutputProperty[];
    for: string;
    forType: string;
    forUnits: string;

    // deprecated but needed in config for old imports to work
    halt_if: undefined;
    halt_if_type: undefined;
    halt_if_compare: undefined;
    state_type: undefined;
    override_topic: boolean;
    state_location: string;
    override_payload: string;
    entity_location: string;
    override_data: string;
}

const conditionTypes = () =>
    nodeEntityConditionTypes(
        contextConditionType(['flow', 'global', TypedInputTypes.Message]),
    );

const VALUE_TYPES = [TypedInputTypes.Message, ...NODE_ENTITY_VALUE_TYPES];

const CurrentStateEditor: EditorNodeDef<CurrentStateEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    outputLabels: conditionsOutputLabels,
    icon: 'ha-current-state.svg',
    paletteLabel: () => i18n('api-current-state.node.name'),
    label: function () {
        return (
            this.name ||
            i18n('api-current-state.node.default_name', {
                entityId: String(this.entity_id),
            })
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.CurrentState) },
        outputs: { value: 1 },
        conditions: conditionsDefault(conditionTypes),
        entity_id: { value: '' },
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
            validate: validateOutputProperties,
        },
        for: { value: '0' },
        forType: { value: 'num' },
        forUnits: { value: 'minutes' },

        // deprecated but needed in config for old imports to work
        halt_if: { value: undefined },
        halt_if_type: { value: undefined },
        halt_if_compare: { value: undefined },
        state_type: { value: undefined },
        override_topic: { value: false },
        state_location: { value: 'payload' },
        override_payload: { value: 'msg' }, // state location type
        entity_location: { value: 'data' },
        override_data: { value: 'msg' }, // entity location types
    },
    oneditprepare: function () {
        ha.setup(this);
        const entity = element<HaEntitySelector>('node-input-entity_id');
        const conditions = element<HaConditionsEditor>(
            'current-state-conditions',
        );
        haServer.init(this, '#node-input-server', (serverId) => {
            entity.serverId = serverId;
            conditions.serverId = serverId;
        });
        entity.serverId = haServer.getSelectedServerId();
        conditions.serverId = haServer.getSelectedServerId();
        entity.label = i18n('home-assistant.common.entity_id');

        initNodeEntityConditions(conditions, entity, {
            conditions: this.conditions,
            conditionTypes: conditionTypes(),
            valueTypes: VALUE_TYPES,
        });

        const forRow = element<NRCompoundField>('for-row');
        forRow.label = i18n('home-assistant.common.for');
        const forInput = element<NRTypedInput>('node-input-for');
        forInput.types = [
            TypedInputTypes.Number,
            TypedInputTypes.JSONata,
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ];
        forInput.label = forRow.label;
        // Hidden where For is ignored, which keeps what it holds
        const showFor = (tree: ConditionGroup | undefined) => {
            show(forRow, forApplies(tree));
        };
        conditions.addEventListener('conditions-changed', (event) => {
            showFor((event as CustomEvent).detail.conditions);
        });
        showFor(this.conditions);

        setOutputProperties('current-state-outputs', this.outputProperties, [
            'entity',
            'entityId',
            'entityState',
            'timeSinceChangedMs',
        ]);

        insertSocialBar('current-state');
    },
    oneditsave: function () {
        this.conditions = saveConditions('current-state-conditions');
        this.outputProperties = getOutputProperties('current-state-outputs');
    },
};

export default CurrentStateEditor;
