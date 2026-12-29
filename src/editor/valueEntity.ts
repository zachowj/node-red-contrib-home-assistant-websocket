import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaAttributeList/HaAttributeList';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import type {
    EntityAttribute,
    HaAttributeList,
} from '@ha-websocket/editor-components/components/HaAttributeList/HaAttributeList';
import { getCurrentVersion } from '@ha-websocket/migrations';
import {
    EditorNodeDef,
    EditorNodeInstance,
    EditorWidgetTypedInputType,
} from 'node-red';

import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    EntityType,
    NodeType,
    TypedInputTypes,
    ValueIntegrationMode,
} from '../const';
import { element } from './element';
import ha, { NodeCategory, NodeColor } from './ha';
import { i18n } from './i18n';
import * as integration from './integration';
import { followFields } from './node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
    validateOutputProperties,
} from './output-properties-row';
import { insertSocialBar } from './socialbar';
import { HassNodeProperties, OutputProperty } from './types';
import { inputsRule, sensorEditorRules } from './valueEntityRules';
import { inputCount } from './valueEntitySave';

/** What tells one value entity node's editor from another's. */
interface ValueEntityFacts {
    type: NodeType;
    entityType: EntityType;
    icon: string;
    /** The locale key of the name a node without one shows. */
    labelKey: string;
}

interface ValueEntityProperties extends HassNodeProperties {
    entityConfig: any;
    exposeAsEntityConfig: string;
    mode: ValueIntegrationMode;
    available: string;
    availableType: EditorWidgetTypedInputType;
    outputProperties: OutputProperty[];
}

interface NumberEntityProperties extends ValueEntityProperties {
    value: string;
    valueType: EditorWidgetTypedInputType;
}

interface SensorEntityProperties extends ValueEntityProperties {
    state: string;
    stateType: EditorWidgetTypedInputType;
    attributes: EntityAttribute[];
    inputOverride: string;
}

/** The node's name in its type: its docs page and element ids use it. */
const nodeName = (type: NodeType) => type.replace(/^ha-/, '');

function definition({ type, icon, labelKey }: ValueEntityFacts) {
    return {
        category: NodeCategory.HomeAssistantEntities,
        color: NodeColor.HaBlue,
        outputs: 1,
        icon,
        paletteLabel: () => i18n(`${type}.node.name`),
        label: function (this: EditorNodeInstance<ValueEntityProperties>) {
            return this.name || i18n(labelKey);
        },
        labelStyle: ha.labelStyle,
    };
}

const entityConfigDefault = (entityType: EntityType, required: boolean) => ({
    value: '',
    type: NodeType.EntityConfig,
    filter: (config: { entityType: EntityType }) =>
        config.entityType === entityType,
    required,
});

const availableDefault = (minVersion: string) => ({
    value: 'true',
    validate: function (
        this: EditorNodeInstance<ValueEntityProperties>,
        value: string,
    ) {
        return integration.validateAvailableCompanion(
            minVersion,
            value,
            this.availableType,
            this,
        );
    },
});

const setInputCount = () => {
    element<HTMLInputElement>('node-input-inputs').value = String(
        inputCount(element<NRSelectField>('node-input-mode').value),
    );
};

/**
 * The editor of a value entity whose value Home Assistant and the flow can both
 * set (number, select, text, time). It listens by default.
 */
export function numberEntityEditor(
    facts: ValueEntityFacts,
): EditorNodeDef<NumberEntityProperties> {
    const outputsId = 'entity-outputs';

    return {
        ...definition(facts),
        inputs: 0,
        align: 'left',
        defaults: {
            name: { value: '' },
            version: { value: getCurrentVersion(facts.type) },
            debugenabled: { value: false },
            inputs: { value: 0 },
            outputs: { value: 1 },
            entityConfig: entityConfigDefault(facts.entityType, true),
            exposeAsEntityConfig: entityConfigDefault(EntityType.Switch, false),
            mode: { value: ValueIntegrationMode.Listen },
            value: { value: 'payload' },
            valueType: { value: TypedInputTypes.Message },
            available: availableDefault(COMPANION_MIN_VERSION_INPUT_ENTITY),
            availableType: { value: 'bool' },
            outputProperties: {
                value: [
                    {
                        property: 'payload',
                        propertyType: TypedInputTypes.Message,
                        value: '',
                        valueType: TypedInputTypes.Value,
                    },
                    {
                        property: 'previousValue',
                        propertyType: TypedInputTypes.Message,
                        value: '',
                        valueType: TypedInputTypes.PreviousValue,
                    },
                ],
                validate: validateOutputProperties,
            },
        },
        oneditprepare: function () {
            ha.setup(this);
            followFields(['mode'], inputsRule);
            integration.setupAvailableCompanionWarning(
                COMPANION_MIN_VERSION_INPUT_ENTITY,
            );
            setOutputProperties(outputsId, this.outputProperties, [
                TypedInputTypes.Value,
                TypedInputTypes.PreviousValue,
            ]);
            insertSocialBar(nodeName(facts.type));
        },
        oneditsave: function () {
            setInputCount();
            this.outputProperties = getOutputProperties(outputsId);
        },
    };
}

/**
 * The editor of a sensor or binary sensor, whose value only the flow sets. It
 * sets by default.
 */
export function sensorEntityEditor(
    facts: ValueEntityFacts,
): EditorNodeDef<SensorEntityProperties> {
    const outputsId = `${nodeName(facts.type)}-output-properties`;

    return {
        ...definition(facts),
        inputs: 1,
        align: 'right',
        defaults: {
            name: { value: '' },
            entityConfig: entityConfigDefault(facts.entityType, true),
            version: { value: getCurrentVersion(facts.type) },
            inputs: { value: 1 },
            outputs: { value: 1 },
            mode: { value: ValueIntegrationMode.Set },
            exposeAsEntityConfig: entityConfigDefault(EntityType.Switch, false),
            state: { value: 'payload' },
            stateType: { value: 'msg' },
            available: availableDefault(
                COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
            ),
            availableType: { value: 'bool' },
            attributes: { value: [] },
            inputOverride: { value: 'block' },
            outputProperties: {
                value: [],
                validate: validateOutputProperties,
            },
        },
        oneditprepare: function () {
            // A node saved at the current version can be without a mode, so no
            // migration fills it in; Done saves what is selected here. Setting
            // it fires no change, so it comes before the rows that follow it
            const mode = element<NRSelectField>('node-input-mode');
            if (!mode.value) mode.value = ValueIntegrationMode.Set;

            ha.setup(this);
            integration.setupAvailableCompanionWarning(
                COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
            );
            element<HaAttributeList>('attributes').value = [
                ...(this.attributes ?? []),
            ];
            setOutputProperties(outputsId, this.outputProperties);
            followFields(['mode'], sensorEditorRules(outputsId));
            insertSocialBar(nodeName(facts.type));
        },
        oneditsave: function () {
            setInputCount();
            this.attributes = element<HaAttributeList>('attributes').value;
            this.outputProperties = getOutputProperties(outputsId);
        },
    };
}
