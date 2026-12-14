import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import {
    type ConditionType,
    type HaConditionsEditor,
    isValidConditions,
} from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import {
    cleanTargets,
    type HaTargetList,
    type Targets,
    type TargetType,
} from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { hasConditions } from '../../common/conditions/hasConditions';
import type { ConditionGroup } from '../../common/conditions/types';
import { IdSelectorType } from '../../common/const';
import {
    EntityStateCastType,
    EntityType,
    NodeType,
    TypedInputTypes,
} from '../../const';
import * as haOutputs from '../../editor/components/output-properties';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';
import { EntitySelectorList } from './index';

declare const RED: EditorRED;

interface EventsStateEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    exposeAsEntityConfig: string;
    entities: EntitySelectorList;
    outputInitially: boolean;
    conditions: ConditionGroup;
    outputOnlyOnStateChange: boolean;
    for: string;
    forType: string;
    forUnits: string;
    ignorePrevStateNull: boolean;
    ignorePrevStateUnknown: boolean;
    ignorePrevStateUnavailable: boolean;
    ignoreCurrentStateUnknown: boolean;
    ignoreCurrentStateUnavailable: boolean;
    outputProperties: OutputProperty[];

    // deprecated but needed for migration
    entityId: undefined;
    entityIdType: undefined;
    entityidfilter: undefined;
    entityidfiltertype: undefined;
    outputinitially: undefined;
    state_type: undefined;
    haltifstate: undefined;
    halt_if_type: undefined;
    halt_if_compare: undefined;
    output_only_on_state_change: undefined;
    stateType: undefined;
    ifState: undefined;
    ifStateType: undefined;
    ifStateOperator: undefined;
}

/** The leaf only this node has: a property of the entity that triggered it. */
const triggerEntityType = (): ConditionType => ({
    value: 'trigger_entity',
    label: i18n('server-state-changed.label.condition.trigger_entity'),
    fields: [
        {
            type: 'select',
            key: 'state',
            label: i18n('server-state-changed.label.condition.state'),
            options: ['new', 'old'].map((value) => ({
                value,
                label: i18n(
                    `server-state-changed.label.condition.state_option.${value}`,
                ),
            })),
        },
        {
            type: 'property',
            label: i18n('server-state-changed.label.condition.property'),
            default: 'state',
        },
        { type: 'comparison', cast: true },
    ],
});

const conditionTypes = () => [
    triggerEntityType(),
    'entity',
    'context',
    'jsonata',
];

const VALUE_TYPES = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.JSONata,
    TypedInputTypes.Flow,
    TypedInputTypes.Global,
    // Here a path into the entity's new or old state
    { value: TypedInputTypes.Entity, label: 'entity.' },
    { value: TypedInputTypes.PrevEntity, label: 'prevEntity.' },
];

const EventsStateEditor: EditorNodeDef<EventsStateEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 1,
    outputLabels: function (index) {
        if (this.outputs !== 2) return undefined;
        return i18n(
            index === 0
                ? 'server-state-changed.label.conditions_pass'
                : 'server-state-changed.label.conditions_fail',
        );
    },
    icon: 'ha-events-state-changed.svg',
    paletteLabel: 'events: state',
    label: function () {
        let label: string[] = [];
        if (this.entities) {
            Object.entries(this.entities).forEach(([, ids]) => {
                if (Array.isArray(ids) && ids?.length) {
                    label = [...label, ...ids];
                }
            });
        }

        return this.name || `state_changed: ${label}`;
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: RED.settings.get('serverStateChangedVersion', 0) },
        outputs: { value: 1 },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        entities: {
            value: {
                [IdSelectorType.Entity]: [''],
                [IdSelectorType.Substring]: [],
                [IdSelectorType.Regex]: [],
            },
            // TODO: After v1.0 uncomment validation because now it will throw errors for nodes that have a version prior to 6
            // validate: (value) => {
            //     if (!value) {
            //         return false;
            //     }

            //     Object.entries(value).forEach(([_, ids]) => {
            //         if (Array.isArray(ids)) {
            //             if (ids.some((id) => id.length)) {
            //                 return true;
            //             }
            //         }
            //     });

            //     return false;
            // },
        },
        outputInitially: { value: false },
        conditions: {
            value: { condition: 'and', conditions: [] },
            // Nodes from before version 7 have none until they are migrated
            validate: (value) =>
                !value ||
                // DefinitelyTyped types every value as a string
                isValidConditions(
                    value as unknown as ConditionGroup,
                    conditionTypes(),
                ),
        },
        outputOnlyOnStateChange: { value: true },
        for: { value: '0' },
        forType: { value: 'num' },
        forUnits: { value: 'minutes' },
        ignorePrevStateNull: { value: false },
        ignorePrevStateUnknown: { value: false },
        ignorePrevStateUnavailable: { value: false },
        ignoreCurrentStateUnknown: { value: false },
        ignoreCurrentStateUnavailable: { value: false },
        outputProperties: {
            value: [
                {
                    property: 'payload',
                    propertyType: TypedInputTypes.Message,
                    value: EntityStateCastType.String,
                    valueType: 'entityState',
                },
                {
                    property: 'topic',
                    propertyType: TypedInputTypes.Message,
                    value: '',
                    valueType: 'triggerId',
                },
            ],
            validate: haOutputs.validate,
        },

        // deprecated but needed for migration
        entityId: { value: undefined },
        entityIdType: { value: undefined },
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
        entityidfilter: { value: undefined },
        entityidfiltertype: { value: undefined },
        outputinitially: { value: undefined },
        state_type: { value: undefined },
        haltifstate: { value: undefined },
        halt_if_type: { value: undefined },
        halt_if_compare: { value: undefined },
        output_only_on_state_change: { value: undefined },
        stateType: { value: undefined },
        ifState: { value: undefined },
        ifStateType: { value: undefined },
        ifStateOperator: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const targetTypes: TargetType[] = [
            IdSelectorType.Entity,
            IdSelectorType.Substring,
            IdSelectorType.Regex,
        ];
        const targets = element<HaTargetList>('entity-list');
        const conditions = element<HaConditionsEditor>(
            'events-state-conditions',
        );
        haServer.init(this, '#node-input-server', (serverId) => {
            targets.serverId = serverId;
            conditions.serverId = serverId;
        });
        targets.serverId = haServer.getSelectedServerId();
        targets.label = i18n('server-state-changed.label.entities');
        targets.types = targetTypes;
        targets.value = this.entities as unknown as Targets;

        conditions.serverId = haServer.getSelectedServerId();
        conditions.conditionTypes = conditionTypes();
        conditions.valueTypes = VALUE_TYPES;
        conditions.conditions = this.conditions;

        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        const forRow = element<NRCompoundField>('events-state-for');
        forRow.label = i18n('server-state-changed.label.for');
        const forInput = element<NRTypedInput>('node-input-for');
        forInput.types = [
            TypedInputTypes.Number,
            TypedInputTypes.JSONata,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
        ];
        forInput.label = forRow.label;

        setOutputProperties('events-state-outputs', this.outputProperties, [
            'eventData',
            'entityId',
            'entityState',
            'timeSinceChangedMs',
        ]);

        insertSocialBar('events-state');
    },
    oneditsave: function () {
        this.conditions = element<HaConditionsEditor>('events-state-conditions')
            .value as ConditionGroup;
        $('#node-input-outputs').val(hasConditions(this.conditions) ? 2 : 1);
        const targets = element<HaTargetList>('entity-list');
        this.entities = cleanTargets(
            targets.value,
            targets.types,
        ) as unknown as EntitySelectorList;

        this.outputProperties = getOutputProperties('events-state-outputs');
    },
};

export default EventsStateEditor;
