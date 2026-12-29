import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaPropertyCombobox/HaPropertyCombobox';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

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
} from '../../editor/entity-targets-row';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import { i18n } from '../../editor/i18n';
import { followFields } from '../../editor/node-red/fields';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../editor/output-properties-row';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../editor/types';
import { editorRules } from './editorRules';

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
        setEntityTargets('entity-list', this.entities);

        property.placeholder = i18n('ha-wait-until.placeholder.property');

        followFields(['comparator'], editorRules);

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
