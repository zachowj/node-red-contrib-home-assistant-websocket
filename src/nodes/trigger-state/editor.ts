import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaCustomOutputList/HaCustomOutputList';
import '@ha-websocket/editor-components/components/HaStateConstraintList/HaStateConstraintList';

import type { HaCustomOutputList } from '@ha-websocket/editor-components/components/HaCustomOutputList/HaCustomOutputList';
import type { HaStateConstraintList } from '@ha-websocket/editor-components/components/HaStateConstraintList/HaStateConstraintList';
import { comparatorLabel } from '@ha-websocket/editor-components/state-comparisons';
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
} from '../../editor/entity-targets-row';
import { setupEventsStateCopy } from '../../editor/events-state-copy';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import { bindPortMap } from '../../editor/node-red/fields';
import { HassNodeProperties } from '../../editor/types';
import {
    ComparatorPropertyType,
    Constraint,
    CustomOutput,
    PropertyType,
    TargetType,
} from './const';
import { inputCount, savedConstraints, savedOutputs } from './editorSave';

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
            `editor-components.stateConstraintList.propertyType.${co.comparatorPropertyType}`,
        );
        // older rows store comparators that are no longer offered
        const comparator =
            comparatorLabel(co.comparatorType) ?? co.comparatorType;
        return `${property} ${comparator} ${co.comparatorValue}`;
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
        upgradeNotices: { value: [] },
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
        const conditions = element<HaStateConstraintList>('constraint-list');
        const outputs = element<HaCustomOutputList>('output-list');
        conditions.value = this.constraints.map((row) => ({ ...row }));
        outputs.value = this.customOutputs.map((row) => ({ ...row }));
        bindPortMap(outputs);
        setEntityTargets('entity-list', this.entities);

        // What the form says now, saved or not
        const value = (id: string) => element<HTMLInputElement>(id).value;
        const checked = (id: string) => element<HTMLInputElement>(id).checked;
        setupEventsStateCopy('trigger-state-copy', () => ({
            name: value('node-input-name'),
            server: value('node-input-server'),
            exposeAsEntityConfig: value('node-input-exposeAsEntityConfig'),
            entities: getEntityTargets('entity-list'),
            constraints: savedConstraints(conditions.value),
            customOutputs: outputs.value,
            outputInitially: checked('node-input-outputInitially'),
            stateType: value('node-input-stateType'),
            enableInput: checked('node-input-enableInput'),
            debugEnabled: checked('node-input-debugEnabled'),
        }));
    },
    oneditsave: function () {
        element<HTMLInputElement>('node-input-inputs').value = inputCount(
            element<HTMLInputElement>('node-input-enableInput').checked,
        );

        this.constraints = savedConstraints(
            element<HaStateConstraintList>('constraint-list').value,
        );
        this.customOutputs = savedOutputs(
            element<HaCustomOutputList>('output-list').value,
        );

        this.entities = getEntityTargets('entity-list');
    },
};

export default TriggerStateEditor;
