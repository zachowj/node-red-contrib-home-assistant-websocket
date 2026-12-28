import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import {
    type ConditionType,
    type HaConditionsEditor,
} from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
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
    setEntityTargetsServer,
} from '../../editor/entity-targets-row';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import {
    conditionsDefault,
    conditionsOutputLabels,
    saveConditions,
} from '../../editor/node-conditions';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { OutputProperty } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';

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
            label: i18n('home-assistant.common.state'),
            options: ['new', 'old'].map((value) => ({
                value,
                label: i18n(
                    `server-state-changed.label.condition.state_option.${value}`,
                ),
            })),
        },
        {
            type: 'property',
            label: i18n('editor-components.common.property'),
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
        ha.setup(this);
        const conditions = element<HaConditionsEditor>(
            'events-state-conditions',
        );
        haServer.init(this, '#node-input-server', (serverId) => {
            setEntityTargetsServer('entity-list', serverId);
            conditions.serverId = serverId;
        });
        setEntityTargets(
            'entity-list',
            this.entities,
            haServer.getSelectedServerId(),
        );

        conditions.serverId = haServer.getSelectedServerId();
        conditions.conditionTypes = conditionTypes();
        conditions.valueTypes = VALUE_TYPES;
        conditions.conditions = this.conditions;

        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        const forRow = element<NRCompoundField>('events-state-for');
        forRow.label = i18n('home-assistant.common.for');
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
        this.conditions = saveConditions('events-state-conditions');
        this.entities = getEntityTargets('entity-list');

        this.outputProperties = getOutputProperties('events-state-outputs');
    },
};

export default EventsStateEditor;
