import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaEntityConfigForm/HaEntityConfigForm';

import type {
    EntityConfigEntry,
    EntityConfigField,
} from '@ha-websocket/editor-components/components/HaEntityConfigForm/HaEntityConfigForm';
import { COMPANION_RELEASES_URL } from '@ha-websocket/editor-components/integration';
import { isValidObjectId } from '@ha-websocket/editor-components/object-id';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { NodeType } from '../../../const';
import { element, show } from '../../../editor/element';
import { setEntityType } from '../../../editor/entityType';
import ha, { NodeCategory } from '../../../editor/ha';
import { i18n } from '../../../editor/i18n';
import {
    ENTITY_ID_MIN_INTEGRATION_VERSION,
    isIntegrationOlderThan,
    onIntegrationVersion,
} from '../../../editor/integration';
import { onFieldChange, showRowsWhen } from '../../../editor/node-red/fields';
import { adminGet } from '../../../editor/node-red/requests';
import {
    defaultHaConfigOptions,
    HaConfigOption,
    haConfigOptions,
} from './data';

declare const RED: EditorRED;

interface EntityConfigEditorNodeProperties extends EditorNodeProperties {
    version: number;
    server: string;
    deviceConfig: string;
    entityType: string;
    haConfig: EntityConfigEntry[];
    resend: boolean;
    persistConfig: boolean;
    debugEnabled: boolean;
}

const findProperty = (haConfig: EntityConfigEntry[], property: string) =>
    haConfig.find((c) => c.property === property)?.value;

const FORM_ID = 'ha-entity-config-form';

/** The type picked in this config's tray, if it's the one open. */
const getSelectedEntityType = (nodeId: string) => {
    const select = document.querySelector<HTMLSelectElement>(
        '#node-config-input-entityType',
    );
    return select?.dataset.nodeId === nodeId ? select.value : undefined;
};

const label = (id: string) => i18n(`ha-entity-config.data.label.${id}`);

/** The form's field for an option of the entity type, with its texts. */
const toField = ({ id, type, values }: HaConfigOption): EntityConfigField => ({
    id,
    type,
    values,
    label: label(id),
    ...(type === 'select' && {
        optionLabels: Object.fromEntries(
            (values as string[])
                .filter(Boolean)
                .map((value) => [value, label(`${id}_options.${value}`)]),
        ),
    }),
});

const fieldsFor = (entityType: string) =>
    [
        ...defaultHaConfigOptions,
        ...(haConfigOptions[entityType as keyof typeof haConfigOptions] ?? []),
    ].map(toField);

/** The entity type's options, in the `haConfig` form. */
function setupForm(nodeId: string, haConfig: EntityConfigEntry[]) {
    const form =
        element<HTMLElementTagNameMap['ha-ws-entity-config-form']>(FORM_ID);
    const server = document.querySelector<HTMLInputElement>(
        '#node-config-input-server',
    )!;

    form.labels = {
        currentValue: label('current_value'),
        objectIdHelp: label('object_id_help'),
        companionAlert: i18n(
            'ha-entity-config.data.label.object_id_companion_alert',
            { version: ENTITY_ID_MIN_INTEGRATION_VERSION },
        ),
        releases: i18n('editor-components.common.companionReleases'),
        option: label('option'),
    };
    form.releasesUrl = COMPANION_RELEASES_URL;
    form.value = haConfig;

    onFieldChange(
        '#node-config-input-entityType',
        (type: HTMLSelectElement) => {
            form.entityType = type.value;
            form.options = fieldsFor(type.value);
        },
        { immediate: true },
    );

    // Older companions ignore the entity ID
    const updateHint = () => {
        form.companionHint = isIntegrationOlderThan(
            ENTITY_ID_MIN_INTEGRATION_VERSION,
            server.value,
        );
    };
    onFieldChange(server, updateHint, { immediate: true });
    onIntegrationVersion('objectIdHint', (serverId) => {
        if (serverId === server.value) updateHint();
    });

    // A new config isn't in the flow yet, so nothing has changed it
    if (RED.nodes.node(nodeId)) {
        adminGet<Record<string, unknown> | null>(
            `homeassistant/runtimeConfig/${nodeId}`,
        )
            .then((config) => {
                form.runtimeValues = config ?? {};
            })
            // the form is complete without them
            .catch(() => {});
    }
}

const EntityConfigEditor: EditorNodeDef<EntityConfigEditorNodeProperties> = {
    category: NodeCategory.Config,
    defaults: {
        server: {
            value: '',
            type: NodeType.Server,
            required: true,
        },
        deviceConfig: {
            value: '',
            type: NodeType.DeviceConfig,
            required: false,
        },
        name: { value: '' },
        version: { value: getCurrentVersion(NodeType.EntityConfig) },
        entityType: {
            value: 'binary_sensor',
            required: true,
        },
        haConfig: {
            value: [],
            validate: function (v) {
                const haConfig = v as unknown as EntityConfigEntry[];
                const objectId = findProperty(haConfig, 'object_id');
                if (
                    typeof objectId === 'string' &&
                    !isValidObjectId(objectId)
                ) {
                    return false;
                }
                // Options are required for select entity types. The tray's type
                // may not be saved yet; without a tray there is only the saved
                // one
                const entityType =
                    getSelectedEntityType(this.id) ?? this.entityType;
                if (entityType === 'select') {
                    const options = findProperty(haConfig, 'options');
                    if (!Array.isArray(options) || !options.length) {
                        return false;
                    }
                }
                return true;
            },
        },
        resend: { value: false },
        persistConfig: { value: false },
        debugEnabled: { value: false },
    },
    label: function () {
        return (
            this.name ||
            (findProperty(this.haConfig ?? [], 'name') as string) ||
            `${this.entityType} ${this.id}`
        );
    },
    oneditprepare: function () {
        ha.setup(this);
        // Node-RED also validates other configs while this tray is open
        element<HTMLSelectElement>(
            'node-config-input-entityType',
        ).dataset.nodeId = this.id;

        if (!this.deviceConfig) {
            element<HTMLSelectElement>('node-config-input-deviceConfig').value =
                '_ADD_';
        }

        // The type is only shown for a new config, which isn't in the flow yet,
        // when the node it's added from doesn't decide the type. Another type
        // would be a different entity in Home Assistant.
        const isTypeSet = setEntityType();
        show(
            element('entity-type-row'),
            !isTypeSet && !RED.nodes.node(this.id),
        );

        showRowsWhen(
            '#node-config-input-resend',
            '#node-config-input-entityType',
            (type) => ['binary_sensor', 'sensor'].includes(type as string),
        );
        setupForm(this.id, this.haConfig);
    },
    oneditsave: function () {
        this.haConfig =
            element<HTMLElementTagNameMap['ha-ws-entity-config-form']>(
                FORM_ID,
            ).value;
    },
};

export default EntityConfigEditor;
