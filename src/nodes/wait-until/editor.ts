import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { HaPropertyCombobox } from '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef } from 'node-red';

import { IdSelectorType } from '../../common/const';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import { ComparatorType, NodeType, TypedInputTypes } from '../../const';
import { element } from '../../editor/element';
import {
    getEntityTargets,
    setEntityTargets,
    setEntityTargetsServer,
} from '../../editor/entity-targets-row';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { onFieldChange } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';

interface WaitUntilEditorNodeProperties extends HassNodeProperties {
    entities: WatchedEntitiesConfig;
    property: string;
    comparator: string;
    value: string;
    valueType: string;
    timeout: string;
    timeoutType: string;
    timeoutUnits: string;
    checkCurrentState: boolean;
    blockInputOverrides: boolean;
    outputProperties: OutputProperty[];

    // deprecated
    entityId: undefined;
    entityIdFilterType: undefined;
    entityLocation: undefined;
    entityLocationType: undefined;
}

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
        property: { value: '' },
        comparator: { value: ComparatorType.Is },
        value: { value: '' },
        valueType: { value: TypedInputTypes.String },
        timeout: { value: '0' },
        timeoutType: { value: TypedInputTypes.Number },
        timeoutUnits: { value: 'seconds' },
        checkCurrentState: { value: true },
        blockInputOverrides: { value: true },
        outputProperties: { value: [] },

        // deprecated but needed to import old versions
        entityId: { value: undefined },
        entityIdFilterType: { value: undefined },
        entityLocation: { value: undefined },
        entityLocationType: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const property = element<HaPropertyCombobox>('node-input-property');
        haServer.init(this, '#node-input-server', (serverId) => {
            setEntityTargetsServer('entity-list', serverId);
            property.serverId = serverId;
        });
        setEntityTargets(
            'entity-list',
            this.entities,
            haServer.getSelectedServerId(),
        );

        property.serverId = haServer.getSelectedServerId();
        property.label = i18n('ha-wait-until.label.wait_until');
        property.placeholder = i18n('ha-wait-until.placeholder.property');

        const entityType = { value: 'entity', label: 'entity.' };
        const defaultTypes = [
            TypedInputTypes.String,
            TypedInputTypes.Number,
            TypedInputTypes.Boolean,
            TypedInputTypes.Regex,
            TypedInputTypes.JSONata,
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
            entityType,
        ];
        const value = element<NRTypedInput>('node-input-value');
        value.label = i18n('ha-wait-until.placeholder.value');

        const updateComparatorTypes = (comparator: string) => {
            let types = defaultTypes;
            property.disabled = comparator === ComparatorType.JSONata;

            switch (comparator) {
                case ComparatorType.Is:
                case ComparatorType.IsNot:
                    break;
                case ComparatorType.IsLessThan:
                case ComparatorType.IsLessThanOrEqual:
                case ComparatorType.IsGreaterThan:
                case ComparatorType.IsGreaterThanOrEqual:
                    types = [
                        TypedInputTypes.Number,
                        TypedInputTypes.JSONata,
                        TypedInputTypes.Message,
                        TypedInputTypes.Flow,
                        TypedInputTypes.Global,
                        entityType,
                    ];
                    break;
                case ComparatorType.Includes:
                case ComparatorType.DoesNotInclude:
                    types = [
                        TypedInputTypes.String,
                        TypedInputTypes.JSONata,
                        TypedInputTypes.Message,
                        TypedInputTypes.Flow,
                        TypedInputTypes.Global,
                    ];
                    break;
                case ComparatorType.JSONata:
                    types = [TypedInputTypes.JSONata];
                    break;
            }
            value.types = types;
        };
        const offers = (type: string) =>
            value.types.some(
                (t) => (typeof t === 'string' ? t : t.value) === type,
            );
        onFieldChange<HTMLSelectElement>(
            '#node-input-comparator',
            (comparator) => {
                const wasOffered = offers(value.type);
                updateComparatorTypes(comparator.value);
                // the new comparator can't use the type: take its first. A
                // type that was never offered is a stored one, and is left
                // alone.
                if (wasOffered && !offers(value.type)) {
                    const [first] = value.types;
                    value.type =
                        typeof first === 'string' ? first : first.value;
                }
            },
        );
        updateComparatorTypes(this.comparator);

        const timeoutRow = element<NRCompoundField>('wait-until-timeout');
        timeoutRow.label = i18n('home-assistant.common.timeout');
        const timeout = element<NRTypedInput>('node-input-timeout');
        timeout.types = [TypedInputTypes.Number, TypedInputTypes.JSONata];
        timeout.label = i18n('home-assistant.common.timeout');

        setOutputProperties('wait-until-outputs', this.outputProperties, [
            'entity',
            'timeSinceChangedMs',
            'timedOut',
        ]);

        insertSocialBar('wait-until');
    },
    oneditsave: function () {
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
