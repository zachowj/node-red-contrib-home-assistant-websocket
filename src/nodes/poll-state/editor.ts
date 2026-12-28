import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { HaConditionsEditor } from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import type { HaEntitySelector } from '@ha-websocket/editor-components/components/HaSelector/HaEntitySelector';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import type { ConditionGroup } from '../../common/conditions/types';
import { EntityType, NodeType, TimeUnit, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    conditionsDefault,
    conditionsOutputLabels,
    initNodeEntityConditions,
    nodeEntityConditionTypes,
    saveConditions,
} from '../../editor/node-conditions';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { requireValue } from '../../editor/required-field';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

interface PollStateEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    exposeAsEntityConfig: string;
    updateInterval: string;
    updateIntervalType: TypedInputTypes.Number | TypedInputTypes.JSONata;
    updateIntervalUnits: TimeUnit.Seconds | TimeUnit.Minutes | TimeUnit.Hours;
    outputInitially: boolean;
    outputOnChanged: boolean;
    entityId: string;
    conditions: ConditionGroup;
    outputProperties: OutputProperty[];

    // deprecated
    stateType: undefined;
    ifState: undefined;
    ifStateType: undefined;
    ifStateOperator: undefined;
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
    updateinterval: undefined;
    outputinitially: undefined;
    outputonchanged: undefined;
    entity_id: undefined;
    state_type: undefined;
    halt_if: undefined;
    halt_if_type: undefined;
    halt_if_compare: undefined;
}

const PollStateEditor: EditorNodeDef<PollStateEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 1,
    outputLabels: conditionsOutputLabels,
    icon: 'ha-poll-state.svg',
    paletteLabel: () => i18n('poll-state.node.name'),
    label: function () {
        return (
            this.name ||
            i18n('poll-state.node.default_name', {
                entityId: String(this.entityId),
            })
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.PollState) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        updateInterval: { value: '60' },
        updateIntervalType: { value: TypedInputTypes.Number },
        updateIntervalUnits: { value: TimeUnit.Seconds },
        outputInitially: { value: false },
        outputOnChanged: { value: false },
        entityId: { value: '', required: true },
        conditions: conditionsDefault(nodeEntityConditionTypes),
        outputs: { value: 1 },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: 'entityState',
                },
                {
                    property: 'topic',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: 'triggerId',
                },
            ],
            validate: validateOutputProperties,
        },

        // deprecated
        stateType: { value: undefined },
        ifState: { value: undefined },
        ifStateType: { value: undefined },
        ifStateOperator: { value: undefined },
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
        updateinterval: { value: undefined },
        outputinitially: { value: undefined },
        outputonchanged: { value: undefined },
        entity_id: { value: undefined },
        state_type: { value: undefined },
        halt_if: { value: undefined },
        halt_if_type: { value: undefined },
        halt_if_compare: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const entity = element<HaEntitySelector>('node-input-entityId');
        const conditions = element<HaConditionsEditor>('poll-state-conditions');
        haServer.init(this, '#node-input-server', (serverId) => {
            entity.serverId = serverId;
            conditions.serverId = serverId;
        });
        entity.serverId = haServer.getSelectedServerId();
        conditions.serverId = haServer.getSelectedServerId();
        entity.label = i18n('home-assistant.common.entity_id');
        requireValue(entity);
        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        const updateIntervalRow = element<NRCompoundField>(
            'poll-state-updateInterval',
        );
        updateIntervalRow.label = i18n('poll-state.label.update_interval');
        const updateInterval = element<NRTypedInput>(
            'node-input-updateInterval',
        );
        updateInterval.types = [
            TypedInputTypes.Number,
            TypedInputTypes.JSONata,
        ];
        updateInterval.label = updateIntervalRow.label;

        initNodeEntityConditions(conditions, entity, {
            conditions: this.conditions,
        });
        setOutputProperties('poll-state-outputs', this.outputProperties, [
            'entity',
            'entityId',
            'entityState',
            'timeSinceChangedMs',
        ]);

        insertSocialBar('poll-state');
    },
    oneditsave: function () {
        this.conditions = saveConditions('poll-state-conditions');
        this.outputProperties = getOutputProperties('poll-state-outputs');
    },
};

export default PollStateEditor;
