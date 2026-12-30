import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import {
    contextConditionType,
    type HaConditionsEditor,
} from '@ha-websocket/editor-components/components/HaConditionsEditor/HaConditionsEditor';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import type { ConditionGroup } from '../../common/conditions/types';
import { IdSelectorType } from '../../common/const';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import { NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import {
    getEntityTargets,
    setEntityTargets,
} from '../../editor/entity-targets-row';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import {
    conditionsDefault,
    NODE_ENTITY_VALUE_TYPES,
    triggeringEntityType,
} from '../../editor/node-conditions';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { HassNodeProperties, OutputProperty } from '../../editor/types';

interface WaitUntilEditorNodeProperties extends HassNodeProperties {
    entities: WatchedEntitiesConfig;
    conditions: ConditionGroup;
    timeout: string;
    timeoutType: string;
    timeoutUnits: string;
    checkCurrentState: boolean;
    blockInputOverrides: boolean;
    outputProperties: OutputProperty[];

    // deprecated
    property: undefined;
    comparator: undefined;
    value: undefined;
    valueType: undefined;
    entityId: undefined;
    entityIdFilterType: undefined;
    entityLocation: undefined;
    entityLocationType: undefined;
}

const conditionTypes = () => [
    triggeringEntityType(),
    'entity',
    contextConditionType(['flow', 'global', TypedInputTypes.Message]),
    'jsonata',
];

const VALUE_TYPES = [TypedInputTypes.Message, ...NODE_ENTITY_VALUE_TYPES];

const WaitUntilEditor: EditorNodeDef<WaitUntilEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    outputLabels: (index) =>
        index === 1 ? i18n('ha-wait-until.node.output_timed_out') : '',
    icon: 'ha-wait-until.svg',
    paletteLabel: () => i18n('ha-wait-until.node.name'),
    label: function () {
        return this.name || i18n('ha-wait-until.node.name');
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.WaitUntil) },
        outputs: { value: 1 },
        entities: {
            value: {
                [IdSelectorType.Entity]: [''],
                [IdSelectorType.Substring]: [],
                [IdSelectorType.Regex]: [],
            },
        },
        conditions: conditionsDefault(conditionTypes),
        timeout: { value: '0' },
        timeoutType: { value: TypedInputTypes.Number },
        timeoutUnits: { value: 'seconds' },
        checkCurrentState: { value: true },
        blockInputOverrides: { value: true },
        outputProperties: { value: [] },

        // deprecated but needed to import old versions
        property: { value: undefined },
        comparator: { value: undefined },
        value: { value: undefined },
        valueType: { value: undefined },
        entityId: { value: undefined },
        entityIdFilterType: { value: undefined },
        entityLocation: { value: undefined },
        entityLocationType: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const conditions = element<HaConditionsEditor>('wait-until-conditions');
        setEntityTargets('entity-list', this.entities);

        conditions.conditionTypes = conditionTypes();
        conditions.valueTypes = VALUE_TYPES;
        conditions.conditions = this.conditions;

        setOutputProperties('wait-until-outputs', this.outputProperties, [
            'entity',
            'timeSinceChangedMs',
            'timedOut',
        ]);
    },
    oneditsave: function () {
        this.conditions = element<HaConditionsEditor>('wait-until-conditions')
            .value as ConditionGroup;
        this.entities = getEntityTargets('entity-list');

        // timeout
        const timeoutType = element<HTMLInputElement>(
            'node-input-timeoutType',
        ).value;
        const timeout = element<NRTypedInput>('node-input-timeout').value;
        this.outputs =
            timeoutType === TypedInputTypes.JSONata ||
            (timeoutType === TypedInputTypes.Number && Number(timeout) > 0)
                ? 2
                : 1;

        // output properties
        this.outputProperties = getOutputProperties('wait-until-outputs');
    },
};
export default WaitUntilEditor;
