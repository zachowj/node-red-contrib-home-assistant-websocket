import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { IdSelectorType } from '../../common/const';
import { TransformType } from '../../common/TransformState';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import {
    ComparatorType,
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
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';
import {
    ComparatorPropertyType,
    Constraint,
    CustomOutput,
    PropertyType,
    TargetType,
} from './const';
import { getConditions, setupConditions } from './editor/conditions';
import { comparators } from './editor/options';
import { getOutputs, type OutputRow, setupOutputs } from './editor/outputs';

interface TriggerStateEditorNodeProperties extends HassNodeProperties {
    entities: WatchedEntitiesConfig;
    constraints: Constraint[];
    customOutputs: CustomOutput[];
    outputInitially: boolean;
    stateType: TransformType;
    enableInput: boolean;

    // deprecated but still needed for migration
    entityId: undefined;
    entityIdType: undefined;
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
    entityid: undefined;
    entityidfiltertype: undefined;
    debugenabled: undefined;
    customoutputs: undefined;
    outputinitially: undefined;
    state_type: undefined;
}

const TriggerStateEditor: EditorNodeDef<TriggerStateEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 2,
    outputLabels: function (index) {
        const NUM_DEFAULT_OUTPUTS = 2;

        if (index === 0) return i18n('trigger-state.node.output.allowed');
        if (index === 1) return i18n('trigger-state.node.output.blocked');

        // Get custom output by length minus default outputs
        const co = this.customOutputs[index - NUM_DEFAULT_OUTPUTS];
        if (co.comparatorPropertyType === ComparatorPropertyType.Always) {
            return i18n('trigger-state.node.output.always');
        }
        const property = i18n(
            `trigger-state.label.target_type_option.${co.comparatorPropertyType}`,
        );
        // older rows store comparators that are no longer offered
        const comparator = comparators.find(
            ([type]) => type === co.comparatorType,
        );
        return `${property} ${comparator ? i18n(comparator[1]) : co.comparatorType} ${co.comparatorValue}`;
    },
    icon: 'font-awesome/fa-map-signs',
    paletteLabel: () => i18n('trigger-state.node.name'),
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
            i18n('trigger-state.node.default_name', {
                entities: String(label),
            })
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.TriggerState) },
        inputs: { value: 0 },
        outputs: { value: 2 },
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
        debugEnabled: { value: false },
        constraints: {
            value: [
                {
                    targetType: TargetType.ThisEntity,
                    targetValue: '',
                    propertyType: PropertyType.CurrentState,
                    propertyValue: 'new_state.state',
                    comparatorType: ComparatorType.Is,
                    comparatorValueDatatype: TypedInputTypes.String,
                    comparatorValue: '',
                },
            ],
        },
        customOutputs: { value: [] },
        outputInitially: { value: false },
        stateType: { value: TransformType.String },
        enableInput: { value: false },

        // deprecated but still needed for migration
        entityId: { value: undefined },
        entityIdType: { value: undefined },
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
        entityid: { value: undefined },
        entityidfiltertype: { value: undefined },
        debugenabled: { value: undefined },
        customoutputs: { value: undefined },
        outputinitially: { value: undefined },
        state_type: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const conditions =
            element<NREditableList<Constraint>>('constraint-list');
        const outputs = element<NREditableList<OutputRow>>('output-list');
        haServer.init(this, '#node-input-server', (serverId) => {
            setEntityTargetsServer('entity-list', serverId);
            conditions.requestUpdate();
            outputs.requestUpdate();
        });
        setupConditions(
            conditions,
            this.constraints,
            haServer.getSelectedServerId,
        );
        setEntityTargets(
            'entity-list',
            this.entities,
            haServer.getSelectedServerId(),
        );
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        exposeNode.init(this);

        setupOutputs(
            outputs,
            this.customOutputs,
            haServer.getSelectedServerId,
            (map) => {
                element<HTMLInputElement>('node-input-outputs').value =
                    JSON.stringify(map);
            },
        );

        insertSocialBar('trigger-state');
    },
    oneditsave: function () {
        element<HTMLInputElement>('node-input-inputs').value =
            element<HTMLInputElement>('node-input-enableInput').checked
                ? '1'
                : '0';

        this.constraints = getConditions(
            element<NREditableList<Constraint>>('constraint-list'),
        );
        this.customOutputs = getOutputs(
            element<NREditableList<OutputRow>>('output-list'),
        );

        this.entities = getEntityTargets('entity-list');
    },
};

export default TriggerStateEditor;
