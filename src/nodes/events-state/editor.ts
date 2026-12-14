import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import {
    cleanTargets,
    type HaTargetList,
    type Targets,
    type TargetType,
} from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { IdSelectorType } from '../../common/const';
import { TransformType } from '../../common/TransformState';
import {
    ComparatorType,
    EntityStateCastType,
    EntityType,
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
    stateType: TransformType;
    ifState: string;
    ifStateType: TypedInputTypes;
    ifStateOperator: string;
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
}

const EventsStateEditor: EditorNodeDef<EventsStateEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 1,
    outputLabels: ["'If State' is true", "'If State' is false"],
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
        stateType: { value: TransformType.String },
        ifState: { value: '' },
        ifStateType: { value: TypedInputTypes.String },
        ifStateOperator: { value: ComparatorType.Is },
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
    },
    oneditprepare: function () {
        ha.setup(this);
        const targetTypes: TargetType[] = [
            IdSelectorType.Entity,
            IdSelectorType.Substring,
            IdSelectorType.Regex,
        ];
        const targets = element<HaTargetList>('entity-list');
        haServer.init(this, '#node-input-server', (serverId) => {
            targets.serverId = serverId;
        });
        targets.serverId = haServer.getSelectedServerId();
        targets.label = i18n('server-state-changed.label.entities');
        targets.types = targetTypes;
        targets.value = this.entities as unknown as Targets;

        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        ifState.init(
            '#node-input-ifState',
            '#node-input-ifStateType',
            '#node-input-ifStateOperator',
        );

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
        renderDeprecatedSettings(this, [DeprecatedSettingType.StateType]);
    },
    oneditsave: function () {
        const outputs =
            $('#node-input-ifState').val() ||
            $('#node-input-ifStateType').val() === 'habool'
                ? 2
                : 1;
        $('#node-input-outputs').val(outputs);
        const targets = element<HaTargetList>('entity-list');
        this.entities = cleanTargets(
            targets.value,
            targets.types,
        ) as unknown as EntitySelectorList;

        this.outputProperties = getOutputProperties('events-state-outputs');
    },
};

export default EventsStateEditor;
