import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/HaFieldForm/HaFieldForm';
import '@ha-websocket/editor-components/components/HaSelector/HaActionSelector';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRCompoundField } from '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import type { HaFieldForm } from '@ha-websocket/editor-components/components/HaFieldForm/HaFieldForm';
import type { HaActionSelector } from '@ha-websocket/editor-components/components/HaSelector/HaActionSelector';
import {
    cleanTargets,
    type HaTargetList,
    type TargetType,
} from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';
import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
import {
    expressionIsBalanced,
    type FieldProblem,
} from '@ha-websocket/editor-components/field-problems';
import type { FieldValue } from '@ha-websocket/editor-components/field-schema';
import { getCurrentVersion } from '@ha-websocket/migrations';
import type { HassService } from 'home-assistant-js-websocket';
import type jsonata from 'jsonata';
import { EditorNodeDef, EditorNodeProperties } from 'node-red';

import { IdSelectorType } from '../../../common/const';
import { NodeType, TypedInputTypes } from '../../../const';
import * as haOutputs from '../../../editor/components/output-properties';
import { changeEvent, changes, type StoreKind } from '../../../editor/data';
import { dataValidator } from '../../../editor/data-validator';
import { element } from '../../../editor/element';
import ha, { NodeCategory, NodeColor } from '../../../editor/ha';
import * as haResources from '../../../editor/haResources';
import * as haServer from '../../../editor/haserver';
import { i18n } from '../../../editor/i18n';
import {
    getOutputProperties,
    setOutputProperties,
} from '../../../editor/output-properties-row';
import { insertSocialBar } from '../../../editor/socialbar';
import { OutputProperty } from '../../../editor/types';
import { type ActionName, JSONATA, parseActionName } from '../shared';
import { buildFieldSchema } from './field-schema';
import {
    type ActionFormInputs,
    actionFormState,
    convertFormData,
} from './form-state';
import { type ImportedCall } from './import-action';
import { openImportDialog } from './import-dialog';
import { pickAction } from './pick-action';
import { createLabelLoader, loadActionDescription } from './translations';

/** The data the offered targets are filtered from. */
const TARGET_DATA: StoreKind[] = [
    'entities',
    'entityRegistry',
    'devices',
    'areas',
    'floors',
    'labels',
];

/** Node-RED's editor loads JSONata for its own expression editor. */
declare global {
    interface Window {
        jsonata: typeof jsonata;
    }
}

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

/**
 * Sets a property only when its content differs: most pushes from Home
 * Assistant change nothing here, and a new object would render the form again.
 */
function setIfChanged<T extends object, K extends keyof T>(
    target: T,
    key: K,
    value: T[K],
): void {
    if (JSON.stringify(target[key]) !== JSON.stringify(value)) {
        target[key] = value;
    }
}

const show = (target: HTMLElement, shown: boolean) =>
    setIfChanged(target.style, 'display', shown ? '' : 'none');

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
    actionFields: FieldValue;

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
        version: { value: getCurrentVersion(NodeType.Action) },
        debugenabled: { value: false },
        action: { value: '' },
        floorId: { value: [] },
        areaId: { value: [] },
        deviceId: { value: [] },
        entityId: { value: [] },
        labelId: { value: [] },
        actionFields: {
            value: {},
            // only a broken expression makes the node invalid: a missing
            // required field or a rejected fixed value may still be met by
            // data or the message
            validate: (value: unknown) =>
                Object.values((value ?? {}) as FieldValue).every(
                    (entry) =>
                        entry.type !== JSONATA ||
                        typeof entry.value !== 'string' ||
                        expressionIsBalanced(entry.value),
                ),
        },
        data: {
            value: '',
            validate: dataValidator(),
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
        targets.addMenu = true;
        targets.value = {
            floor: this.floorId,
            area: this.areaId,
            device: this.deviceId,
            entity: this.entityId,
            label: this.labelId,
        };
        const fields = element<HaFieldForm>('action-fields');
        fields.value = this.actionFields ?? {};
        // a broken expression is flagged on the node as soon as it is typed
        fields.addEventListener('validity-change', (e) => {
            const { problems } = (
                e as CustomEvent<{ problems: FieldProblem[] }>
            ).detail;
            const broken = problems.some((p) => p.kind === 'expression');
            fields.classList.toggle('input-error', broken);
        });
        // the form renders at once; translations swap in when they arrive
        let labelledFor = '';
        const labelLoader = createLabelLoader((category, domains) =>
            haResources.getTranslations(
                fields.serverId ?? '',
                category,
                domains,
            ),
        );
        const updateLabels = (serverId: string, action: ActionName) => {
            const key =
                serverId && fields.schema.length
                    ? `${serverId}|${action.domain}.${action.service}`
                    : '';
            if (key === labelledFor) return;
            labelledFor = key;
            fields.labels = undefined;
            if (!key) {
                labelLoader.cancel();
                return;
            }
            labelLoader.load(
                fields.schema,
                action,
                (labels) => (fields.labels = labels),
            );
        };
        const dataRow = element<NRCompoundField>('action-data');
        dataRow.label = i18n('ha-action.label.data');
        const data = element<NRTypedInput>('node-input-data');
        data.label = dataRow.label;
        data.types = [TypedInputTypes.JSONata, TypedInputTypes.JSON];
        const convertRow = element('ha-action-convert-row');
        const convertButton = element<HTMLButtonElement>('ha-action-convert');
        const convertReason = element('ha-action-convert-reason');
        const altTags = element<HTMLInputElement>('node-input-mustacheAltTags');
        // under the picker: what the action does, then a "?" to the
        // integration's documentation
        const info = element('ha-action-info');
        const description = element('ha-action-description');
        const docs = element<HTMLAnchorElement>('ha-action-docs');
        let docsFor = '';
        const updateInfo = (
            serverId: string,
            { domain, service }: ActionName,
            known?: HassService,
        ) => {
            const key = known ? `${serverId}|${domain}.${service}` : '';
            if (key !== docsFor) {
                docsFor = key;
                docs.hidden = true;
                // the untranslated text first; the translated one swaps in
                description.textContent = known?.description ?? '';
                if (key) {
                    loadActionDescription(
                        (category, domains) =>
                            haResources.getTranslations(
                                serverId,
                                category,
                                domains,
                            ),
                        { domain, service },
                        known?.description_placeholders as
                            Record<string, unknown> | undefined,
                    ).then((translated) => {
                        if (key !== docsFor || !translated) return;
                        description.textContent = translated;
                        info.hidden = false;
                    });
                    haResources
                        .getDocumentationUrl(serverId, domain)
                        .then((url) => {
                            // the pick or the server changed while waiting
                            if (key !== docsFor || !url) return;
                            const label = i18n(
                                'ha-action.label.documentation',
                                { action: `${domain}.${service}` },
                            );
                            docs.href = url;
                            docs.title = label;
                            docs.setAttribute('aria-label', label);
                            docs.hidden = false;
                            info.hidden = false;
                        });
                }
            }
            info.hidden = !description.textContent && docs.hidden;
        };
        const heldTargets = () => cleanTargets(targets.value, types);
        const holdsTargets = () =>
            Object.values(heldTargets()).some((ids) => ids.length > 0);
        // as of the last action or server change, so that the row doesn't go
        // while its last target is being removed
        let targetsHeld = false;
        const formInputs = (): ActionFormInputs => ({
            action: String(action.value ?? ''),
            targets: heldTargets(),
            targetsHeld,
            fields: fields.value,
            data: String(data.value ?? ''),
            dataType: data.type,
            altTags: altTags.checked,
            services: haServer.getServices(),
            registries: haServer.getRegistries(),
            jsonata: window.jsonata,
        });
        /** Brings all the form shows in line with what it holds. */
        const update = () => {
            const inputs = formInputs();
            const view = actionFormState(inputs);
            setIfChanged(fields, 'schema', view.schema);
            setIfChanged(fields, 'dataKeys', view.dataKeys);
            setIfChanged(fields, 'entityIds', view.entityIds);
            setIfChanged(fields, 'targetsFixed', view.targetsFixed);
            show(fields, view.schema.length > 0);
            setIfChanged(targets, 'allowedIds', view.allowedIds);
            // the list's row, so that no gap is left behind
            show(targets.parentElement as HTMLElement, view.targetRowShown);
            setIfChanged(convertRow, 'hidden', !view.convert.shown);
            setIfChanged(convertButton, 'disabled', !view.convert.enabled);
            setIfChanged(
                convertReason,
                'textContent',
                view.convert.reason
                    ? i18n(`ha-action.convert.${view.convert.reason}`)
                    : '',
            );

            const name = parseActionName(inputs.action);
            updateLabels(fields.serverId, name);
            updateInfo(
                fields.serverId,
                name,
                view.known
                    ? inputs.services[name.domain][name.service]
                    : undefined,
            );
        };
        /** `update`, once the action or the server is another one. */
        const updateForPick = () => {
            targetsHeld = holdsTargets();
            update();
        };
        const setServer = (serverId: string) => {
            action.serverId = serverId;
            targets.serverId = serverId;
            fields.serverId = serverId;
            stopWatching?.();
            const stops = [
                watchServer(serverId, ['services'], () => {
                    // the push may say that the action takes no targets, which
                    // must not hide any added since the last pick
                    targetsHeld ||= holdsTargets();
                    update();
                }),
                watchServer(serverId, TARGET_DATA, update),
            ];
            stopWatching = () => stops.forEach((stop) => stop());
            updateForPick();
        };
        action.addEventListener('value-changed', () => {
            // only a user's pick prunes and fills; loading never emits this
            const picked = pickAction(
                String(action.value ?? ''),
                { targets: targets.value, fields: fields.value },
                haServer.getServices(),
            );
            targets.value = picked.targets;
            fields.value = picked.fields;
            updateForPick();
        });
        targets.addEventListener('change', update);
        // what a field holds completes a media key that Data sets
        fields.addEventListener('change', update);
        // fired as the data is typed and as its type changes
        data.addEventListener('change', update);
        altTags.addEventListener('change', update);
        haServer.init(this, '#node-input-server', setServer);
        setServer(haServer.getSelectedServerId());

        // the overrides stay folded away until the node uses one
        element<HTMLDetailsElement>('action-advanced').open = Boolean(
            this.data || this.mergeContext || this.mustacheAltTags,
        );

        const applyImport = (call: ImportedCall) => {
            action.value = call.action;
            targets.value = { ...call.targets };
            fields.value = call.fields;
            if (!call.summary.jsonata) {
                // the call's data replaces the old, as JSON for one to read
                data.type = TypedInputTypes.JSON;
                data.value = Object.keys(call.data).length
                    ? JSON.stringify(call.data, null, 2)
                    : '';
            }
            updateForPick();
        };
        convertButton.addEventListener('click', () => {
            const result = convertFormData(formInputs());
            if (!result.ok) return;
            fields.value = result.fields;
            data.value = result.data;
            update();
        });
        element('ha-action-import').addEventListener('click', () =>
            openImportDialog({
                schemaFor: (name) => {
                    const { domain, service } = parseActionName(name);
                    return buildFieldSchema(
                        haServer.getServices()?.[domain]?.[service],
                    );
                },
                hasJsonata: () =>
                    data.type === TypedInputTypes.JSONata &&
                    String(data.value ?? '').trim() !== '',
                current: formInputs,
                apply: applyImport,
            }),
        );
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

        this.actionFields = element<HaFieldForm>('action-fields').value;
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
