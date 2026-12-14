import {
    cleanTargets,
    type HaTargetList,
    type Targets,
    type TargetType as ListTargetType,
} from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';
import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { EditorNodeDef, EditorRED } from 'node-red';

import { IdSelectorType } from '../../common/const';
import { TransformType } from '../../common/TransformState';
import {
    ComparatorType,
    EntityType,
    NodeType,
    TypedInputTypes,
} from '../../const';
import {
    DeprecatedSettingType,
    renderDeprecatedSettings,
} from '../../editor/deprecated_settings';
import { element } from '../../editor/element';
import * as exposeNode from '../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../editor/ha';
import * as haServer from '../../editor/haserver';
import { i18n } from '../../editor/i18n';
import { insertSocialBar } from '../../editor/socialbar';
import { HassNodeProperties } from '../../editor/types';
import { saveEntityType } from '../entity-config/editor/helpers';
import { EntitySelectorList } from '../events-state';
import {
    ComparatorPropertyType,
    Constraint,
    CustomOutput,
    PropertyType,
    TargetType,
} from './const';
import { getConditions, setupConditions } from './editor/conditions';
import {
    getOutputs,
    getPortMap,
    type OutputRow,
    setupOutputs,
} from './editor/outputs';

declare const RED: EditorRED;

interface TriggerStateEditorNodeProperties extends HassNodeProperties {
    entities: EntitySelectorList;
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

function writePortMap(storedOutputs: number) {
    const map = getPortMap(
        element<NREditableList<OutputRow>>('output-list'),
        storedOutputs,
    );
    $('#node-input-outputs').val(JSON.stringify(map));
}

const TriggerStateEditor: EditorNodeDef<TriggerStateEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 0,
    outputs: 2,
    outputLabels: function (index) {
        const NUM_DEFAULT_OUTPUTS = 2;

        if (index === 0) return 'allowed';
        if (index === 1) return 'blocked';

        // Get custom output by length minus default outputs
        const co = this.customOutputs[index - NUM_DEFAULT_OUTPUTS];
        let label;
        if (co.comparatorPropertyType === ComparatorPropertyType.Always) {
            label = 'always sent';
        } else {
            label = `${co.comparatorPropertyType.replace(
                '_',
                ' ',
            )} ${co.comparatorType.replace('_', '')} ${co.comparatorValue}`;
        }
        return label;
    },
    icon: 'font-awesome/fa-map-signs',
    paletteLabel: 'trigger: state',
    label: function () {
        let label: string[] = [];
        if (this.entities) {
            Object.entries(this.entities).forEach(([, ids]) => {
                if (Array.isArray(ids) && ids?.length) {
                    label = [...label, ...ids];
                }
            });
        }

        return this.name || `trigger-state: ${label}`;
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: RED.settings.get('triggerStateVersion', 0) },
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
        const targetTypes: ListTargetType[] = [
            IdSelectorType.Entity,
            IdSelectorType.Substring,
            IdSelectorType.Regex,
        ];
        const targets = element<HaTargetList>('entity-list');
        const conditions =
            element<NREditableList<Constraint>>('constraint-list');
        const outputs = element<NREditableList<OutputRow>>('output-list');
        haServer.init(this, '#node-input-server', (serverId) => {
            targets.serverId = serverId;
            conditions.requestUpdate();
            outputs.requestUpdate();
        });
        setupConditions(
            conditions,
            this.constraints,
            haServer.getSelectedServerId,
        );
        targets.serverId = haServer.getSelectedServerId();
        targets.label = i18n('server-state-changed.label.entities');
        targets.types = targetTypes;
        targets.value = this.entities as unknown as Targets;
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        exposeNode.init(this);

        setupOutputs(outputs, this.customOutputs, haServer.getSelectedServerId);
        // also written on each change, for the port labels on the Appearance tab
        const writePorts = () => writePortMap(this.customOutputs.length);
        outputs.addEventListener('change', writePorts);
        writePorts();

        insertSocialBar('trigger-state');
        renderDeprecatedSettings(this, [DeprecatedSettingType.StateType]);
    },
    oneditsave: function () {
        $('#node-input-inputs').val(
            $('#node-input-enableInput').is(':checked') ? 1 : 0,
        );

        this.constraints = getConditions(
            element<NREditableList<Constraint>>('constraint-list'),
        );
        const outputs = element<NREditableList<OutputRow>>('output-list');
        writePortMap(this.customOutputs.length);
        this.customOutputs = getOutputs(outputs);

        const targets = element<HaTargetList>('entity-list');
        this.entities = cleanTargets(
            targets.value,
            targets.types,
        ) as unknown as EntitySelectorList;
    },
};

export default TriggerStateEditor;
