import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaSelector/HaActionSelector';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { HaActionSelector } from '@ha-websocket/editor-components/components/HaSelector/HaActionSelector';
import {
    cleanTargets,
    type HaTargetList,
    type TargetType,
} from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { IdSelectorType } from '../../../common/const';
import { NodeType, TypedInputTypes } from '../../../const';
import * as haOutputs from '../../../editor/components/output-properties';
import { changeEvent, changes, type StoreKind } from '../../../editor/data';
import { element } from '../../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../../editor/ha';
import * as haServer from '../../../editor/haserver';
import { i18n } from '../../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../../editor/output-properties-row';
import { insertSocialBar } from '../../../editor/socialbar';
import { OutputProperty } from '../../../editor/types';
import { loadExampleData, updateServiceSelection } from './service-table';
import { allowedTargetIds } from './target-filter';
import { getTargetFilters, getValidTargets, ValidTarget } from './targets';

declare const RED: EditorRED;

/** The data the offered targets are filtered from. */
const TARGET_DATA: StoreKind[] = [
    'entities',
    'entityRegistry',
    'devices',
    'areas',
    'floors',
    'labels',
];

/** Stops the open tray's watch on its server's data. */
let stopWatching: (() => void) | undefined;

function watchServer(
    serverId: string,
    kinds: StoreKind[],
    listener: () => void,
): () => void {
    const events = kinds.map((kind) => changeEvent(serverId, kind));
    events.forEach((event) => changes.addEventListener(event, listener));
    return () =>
        events.forEach((event) => changes.removeEventListener(event, listener));
}

interface ActionEditorNodeProperties extends EditorNodeProperties {
    server: any;
    version: number;
    debugenabled: boolean;
    name: string;
    action: string;
    data: string;
    dataType: string;
    floorId?: string[];
    areaId?: string[];
    deviceId?: string[];
    entityId?: string[];
    labelId?: string[];
    mergeContext: string;
    mustacheAltTags: boolean;
    queue: string;
    outputProperties: OutputProperty[];
    blockInputOverrides: boolean;

    // deprecated
    domain?: string;
    service?: string;
    target: undefined;
    output_location?: string;
    output_location_type?: string;
    service_domain?: string;
    mergecontext?: string;
}

const ActionEditor: EditorNodeDef<ActionEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.HaBlue,
    inputs: 1,
    outputs: 1,
    icon: 'ha-call-service.svg',
    align: 'right',
    paletteLabel: 'action',
    label: function () {
        return this.name || this.action || 'action';
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: RED.settings.get('apiCallServiceVersion', 0) },
        debugenabled: { value: false },
        action: { value: '' },
        floorId: { value: [] },
        areaId: { value: [] },
        deviceId: { value: [] },
        entityId: { value: [] },
        labelId: { value: [] },
        data: {
            value: '',
            // @ts-expect-error - DefinitelyTyped is missing this property
            validate: RED.validators.typedInput({
                type: 'dateType',
                allowBlank: true,
            }),
        },
        dataType: { value: TypedInputTypes.JSONata },
        mergeContext: { value: '' },
        mustacheAltTags: { value: false },
        outputProperties: {
            value: [],
            validate: haOutputs.validate,
        },
        queue: { value: 'none' },
        blockInputOverrides: { value: true },

        // deprecated
        domain: { value: '' },
        service: { value: '' },
        target: { value: undefined },
        output_location: { value: undefined },
        output_location_type: { value: undefined },
        service_domain: { value: undefined },
        mergecontext: { value: undefined },
    },
    oneditprepare: function () {
        ha.setup(this);
        const action = element<HaActionSelector>('ha-action');
        const targets = element<HaTargetList>('target-list');
        const types: TargetType[] = [
            IdSelectorType.Entity,
            IdSelectorType.Device,
            IdSelectorType.Area,
            IdSelectorType.Floor,
            IdSelectorType.Label,
        ];
        action.label = i18n('ha-action.label.action');
        action.clearable = true;
        action.value = this.action;
        targets.label = i18n('ha-action.label.targets');
        targets.types = types;
        targets.value = {
            floor: this.floorId,
            area: this.areaId,
            device: this.deviceId,
            entity: this.entityId,
            label: this.labelId,
        };
        const takesTargets = () =>
            getValidTargets(action.value as string) === ValidTarget.All;
        const filterTargets = () => {
            const allowed = allowedTargetIds(getTargetFilters(), {
                entities: haServer.getEntities(),
                entityRegistry: haServer.getEntityRegistry(),
                devices: haServer.getDevices(),
                areas: haServer.getAreas(),
                floors: haServer.getFloors(),
                labels: haServer.getLabels(),
            });
            // most pushes change states, which leave the same ids
            if (
                JSON.stringify(allowed) !== JSON.stringify(targets.allowedIds)
            ) {
                targets.allowedIds = allowed;
            }
        };
        const refresh = () => {
            updateServiceSelection();
            filterTargets();
            // stored targets stay in view, to be seen and removed
            const held = Object.values(cleanTargets(targets.value, types)).some(
                (ids) => ids.length > 0,
            );
            // the list's row, so that no gap is left behind
            $(targets)
                .parent()
                .toggle(takesTargets() || held);
        };
        const setServer = (serverId: string) => {
            action.serverId = serverId;
            targets.serverId = serverId;
            stopWatching?.();
            const stops = [
                watchServer(serverId, ['services'], refresh),
                watchServer(serverId, TARGET_DATA, filterTargets),
            ];
            stopWatching = () => stops.forEach((stop) => stop());
            refresh();
        };
        action.addEventListener('value-changed', () => {
            if (!takesTargets()) targets.value = {};
            refresh();
        });
        haServer.init(this, '#node-input-server', setServer);
        setServer(haServer.getSelectedServerId());

        const dataRow = element<NRCompoundField>('action-data');
        dataRow.label = i18n('ha-action.label.data');
        const data = element<NRTypedInput>('node-input-data');
        data.label = dataRow.label;
        data.types = [TypedInputTypes.JSONata, TypedInputTypes.JSON];
        const updateDataType = () =>
            $('#mustacheAltTags').toggle(
                $('#node-input-dataType').val() === TypedInputTypes.JSON,
            );
        data.addEventListener('change', updateDataType);
        updateDataType();

        setOutputProperties('action-outputs', this.outputProperties, [
            'sentData',
            'results',
            'msg',
        ]);

        // Service data info
        $('#example-data').on('click', loadExampleData);

        insertSocialBar('action');
    },
    oneditsave: function () {
        this.action = element<HaActionSelector>('ha-action').value as string;
        // TODO: Remove with version 1.0
        // Here so input overrides still work
        if (this.action.indexOf('.') !== -1) {
            [this.domain, this.service] = this.action.split('.');
        }

        const list = element<HaTargetList>('target-list');
        const targets = cleanTargets(list.value, list.types);
        this.floorId = targets.floor;
        this.areaId = targets.area;
        this.deviceId = targets.device;
        this.entityId = targets.entity;
        this.labelId = targets.label;

        this.outputProperties = getOutputProperties('action-outputs');
        stopWatching?.();
    },
    oneditcancel: function () {
        stopWatching?.();
    },
    oneditdelete: function () {
        stopWatching?.();
    },
};

export default ActionEditor;
