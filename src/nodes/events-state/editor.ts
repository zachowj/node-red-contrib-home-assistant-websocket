import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import { type HaConditionsEditor } from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import type { ConditionGroup } from '../../common/conditions/types';
import { IdSelectorType } from '../../common/const';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import {
    EntityStateCastType,
    EntityType,
    NodeType,
    TypedInputTypes,
} from '../../const';
import { element } from '../../editor/element';
import {
    getEntityTargets,
    setEntityTargets,
} from '../../editor/entity-targets-row';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import {
    conditionsDefault,
    conditionsOutputLabels,
    saveConditions,
    triggeringEntityType,
} from '../../editor/node-conditions';
import { validateOutputProperties } from '../../editor/output-properties-row';
import { getPre1For, setPre1For } from '../../editor/pre1-for-row';
import { OutputProperty } from '../../editor/types';

interface EventsStateEditorNodeProperties extends EditorNodeProperties {
    server: string;
    version: number;
    exposeAsEntityConfig: string;
    entities: WatchedEntitiesConfig;
    outputInitially: boolean;
    conditions: ConditionGroup;
    outputOnlyOnStateChange: boolean;
    for: string;
    forType: string;
    forUnits: string;
    pre1For?: boolean;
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

const conditionTypes = () => [
    triggeringEntityType(['new', 'old']),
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
    outputLabels: conditionsOutputLabels,
    icon: 'ha-events-state-changed.svg',
    paletteLabel: () => i18n('server-state-changed.node.name'),
    label: function () {
        let label: string[] = [];
        if (this.entities) {
            Object.entries(this.entities).forEach(([, ids]) => {
                if (Array.isArray(ids) && ids?.length) {
                    label = [...label, ...ids];
                }
            });
        }

        return (
            this.name ||
            i18n('server-state-changed.node.default_name', {
                entities: String(label),
            })
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.EventsState) },
        upgradeNotices: { value: [] },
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
        conditions: conditionsDefault(conditionTypes),
        outputOnlyOnStateChange: { value: true },
        for: { value: '0' },
        forType: { value: 'num' },
        forUnits: { value: 'minutes' },
        // TODO: Remove in version 2.0
        pre1For: { value: undefined },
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
            validate: validateOutputProperties,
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
        ha.setup(this, {
            outputTypes: [
                'eventData',
                'entityId',
                'entityState',
                'timeSinceChangedMs',
            ],
        });
        const conditions = element<HaConditionsEditor>(
            'events-state-conditions',
        );
        setEntityTargets('entity-list', this.entities);

        // TODO: Remove in version 2.0
        setPre1For('events-state-pre1-for', this.pre1For);

        conditions.conditionTypes = conditionTypes();
        conditions.valueTypes = VALUE_TYPES;
        conditions.conditions = this.conditions;
    },
    oneditsave: function () {
        this.conditions = saveConditions('events-state-conditions');
        this.entities = getEntityTargets('entity-list');
        // TODO: Remove in version 2.0
        this.pre1For = getPre1For('events-state-pre1-for');
    },
};

export default EventsStateEditor;
