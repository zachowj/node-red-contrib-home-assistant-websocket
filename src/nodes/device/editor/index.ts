import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaDeviceFields/HaDeviceFields';
import '@ha-websocket/editor-components/components/HaSelector/HaDeviceSelector';

import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import type {
    DeviceCapability,
    DeviceField,
    HaDeviceFields,
} from '@ha-websocket/editor-components/components/HaDeviceFields/HaDeviceFields';
import type { HaDeviceSelector } from '@ha-websocket/editor-components/components/HaSelector/HaDeviceSelector';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorRED } from 'node-red';

import { EntityType, NodeType, TypedInputTypes } from '../../../const';
import * as haData from '../../../editor/data';
import { element, show } from '../../../editor/element';
import * as exposeNode from '../../../editor/exposenode';
import ha, { NodeCategory, NodeColor } from '../../../editor/ha';
import * as haResources from '../../../editor/haResources';
import * as haServer from '../../../editor/haserver';
import { i18n, i18nPlain } from '../../../editor/i18n';
import { onFieldChange } from '../../../editor/node-red/fields';
import { notifyText } from '../../../editor/notify';
import {
    getOutputProperties,
    setOutputProperties,
    setOutputTypes,
    validateOutputProperties,
} from '../../../editor/output-properties-row';
import { insertSocialBar } from '../../../editor/socialbar';
import { HassNodeProperties, OutputProperty } from '../../../editor/types';
import * as haUtils from '../../../editor/utils';
import {
    HassDeviceAction,
    HassDeviceTrigger,
    HassIcons,
    HassTranslations,
} from '../../../types/home-assistant';
import { saveEntityType } from '../../entity-config/editor/helpers';
import { DeviceType } from '../const';
import * as action from './action';
import * as trigger from './trigger';

declare const RED: EditorRED;

function getDevice(type: string) {
    return type === DeviceType.Action ? action : trigger;
}

type DeviceEvent = HassDeviceTrigger | HassDeviceAction;

// A load shorter than this shows no spinner, so the tray doesn't flicker
const SPINNER_DELAY_MS = 200;

// The open tray's event, set while its extra fields are loaded
let loadedEvent: DeviceEvent | undefined;

// Default icon of a domain from the entity_component icons
function getDomainIcon(icons: HassIcons, domain?: string): string | undefined {
    if (!domain) return;
    const domainIcons = icons[domain] as
        Record<string, { default?: string }> | undefined;
    return domainIcons?._?.default;
}

function validateCapabilities(capabilities: any) {
    if (!Array.isArray(capabilities)) return true;

    for (const capability of capabilities) {
        // a source names what to read, which the node checks when it sends
        if ((capability.valueType ?? 'value') !== 'value') continue;

        switch (capability.type) {
            case 'float':
            case 'number':
                if (!Number.isFinite(Number(capability.value))) {
                    return false;
                }
                break;
            case 'positive_time_period_dict': {
                const sign = Math.sign(capability.value);
                if (sign === -1) return false;
                break;
            }
            case 'duration': {
                if (!capability.value || typeof capability.value !== 'object') {
                    return false;
                }
                const invalid = Object.values(capability.value).some(
                    (v) =>
                        typeof v !== 'number' || !Number.isFinite(v) || v < 0,
                );
                if (invalid) return false;
                break;
            }
        }
    }

    return true;
}

interface DeviceEditorNodeProperties extends HassNodeProperties {
    deviceType: string;
    device: string;
    event?: string | DeviceEvent;
    capabilities?: any[];
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;

    // deprecated but still needed for migration
    exposeToHomeAssistant: undefined;
    haConfig: undefined;
}

const defaultOutputProperties: OutputProperty[] = [
    {
        property: 'payload',
        propertyType: TypedInputTypes.Message,
        value: '',
        valueType: 'eventData',
    },
    {
        property: 'topic',
        propertyType: TypedInputTypes.Message,
        value: '',
        valueType: 'triggerId',
    },
];

/** The rows a node of that type starts with. */
const defaultRows = (type: string): OutputProperty[] =>
    type === DeviceType.Trigger
        ? defaultOutputProperties.map((row) => ({ ...row }))
        : [];

function isDefaultRows(rows: OutputProperty[], type: string): boolean {
    const defaults = defaultRows(type);
    return (
        rows.length === defaults.length &&
        haUtils.compareObjects(rows, defaults) &&
        haUtils.compareObjects(defaults, rows)
    );
}

const DeviceEditor: EditorNodeDef<DeviceEditorNodeProperties> = {
    category: NodeCategory.HomeAssistant,
    color: NodeColor.Beta,
    inputs: 0,
    outputs: 1,
    icon: 'font-awesome/fa-cube',
    paletteLabel: () => i18n('ha-device.node.name'),
    label: function () {
        return (
            this.name ||
            i18n(
                this.deviceType === DeviceType.Action
                    ? 'ha-device.node.default_name_action'
                    : 'ha-device.node.default_name_trigger',
            )
        );
    },
    labelStyle: ha.labelStyle,
    defaults: {
        name: { value: '' },
        server: { value: '', type: NodeType.Server, required: true },
        version: { value: getCurrentVersion(NodeType.Device) },
        exposeAsEntityConfig: {
            value: '',
            type: NodeType.EntityConfig,
            // @ts-ignore - DefinitelyTyped is missing this property
            filter: (config) => config.entityType === EntityType.Switch,
            required: false,
        },
        // @ts-ignore - DefinitelyTyped sets property to unchangable
        inputs: { value: 0 },
        deviceType: { value: DeviceType.Trigger },
        device: { value: '' },
        event: { value: undefined, validate: (v) => v !== undefined },
        capabilities: { value: [], validate: validateCapabilities },
        outputProperties: {
            value: defaultOutputProperties,
            validate: validateOutputProperties,
        },

        // deprecated but still needed for migration
        exposeToHomeAssistant: { value: undefined },
        haConfig: { value: undefined },
    },
    oneditprepare: function () {
        const SERVER_ADD = '_ADD_';
        const serverField = element<HTMLSelectElement>('node-input-server');
        const typeField = element<HTMLSelectElement>('node-input-deviceType');
        const device = element<HaDeviceSelector>('ha-device');
        device.label = i18n('editor-components.common.kind.device');
        device.value = this.device;
        const eventSelect = element<NRSelectField>('event');
        const spinner = element('ha-device-event-spinner');
        const extraFields = element<HaDeviceFields>('ha-device-fields');
        extraFields.labels = {
            hours: i18n('editor-components.common.hours'),
            minutes: i18n('editor-components.common.minutes'),
            seconds: i18n('editor-components.common.seconds'),
            unknownType: (type) =>
                i18n('ha-device.error.unknown_field_type', { type }),
            report: i18n('ha-device.error.report'),
        };

        let event = getDevice(typeField.value);
        let currentType = typeField.value;
        let currentServerId: string;
        let translations: HassTranslations = {};
        let icons: HassIcons = {};
        // Each call takes a new number, so a response that arrives after a
        // newer call was made is dropped instead of overwriting it.
        let eventsRequest = 0;
        let capabilitiesRequest = 0;
        // The listed events, and the one whose extra fields are showing.
        // `oneditsave` saves only while that one is set.
        let events: DeviceEvent[] = [];
        loadedEvent = undefined;

        // The spinner follows the newest load of events or capabilities
        let newestLoad = 0;
        let spinnerTimer: number | undefined;
        const stopSpinner = () => {
            newestLoad++;
            window.clearTimeout(spinnerTimer);
            show(spinner, false);
        };
        const withSpinner = async (load: () => Promise<void>) => {
            stopSpinner();
            const current = newestLoad;
            spinnerTimer = window.setTimeout(
                () => show(spinner, true),
                SPINNER_DELAY_MS,
            );
            try {
                await load();
            } finally {
                if (current === newestLoad) stopSpinner();
            }
        };

        // Node-RED doesn't await oneditprepare and fires `change` on every
        // input as soon as it returns, so everything below that has to see
        // those events is set up before anything is awaited.
        ha.setup(this);
        haServer.init(this, '#node-input-server', (serverId) => {
            if (serverId === currentServerId) return;
            currentServerId = serverId;
            resetElements();
            device.serverId = serverId;

            if (serverId === SERVER_ADD) return;

            withSpinner(() => updateEvents(device.value as string));
        });
        // read after init, which selects the default server for a new node
        currentServerId = serverField.value;
        device.serverId = haServer.getSelectedServerId();
        exposeNode.init(this);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        // Translations and icons for the domains in the event list; both
        // are optional, so missing ones fall back to raw keys and no icon
        const fetchResources = (data: DeviceEvent[]) => {
            const serverId = serverField.value;
            const domains = [
                ...new Set(data.map((item) => item.domain).filter(Boolean)),
            ];
            return Promise.all([
                haResources.getTranslations(
                    serverId,
                    'device_automation',
                    domains,
                ),
                haResources.getIcons(serverId, 'entity_component', domains),
            ]);
        };

        device.addEventListener('value-changed', (event) => {
            const { value } = (event as CustomEvent<{ value: string }>).detail;
            withSpinner(() => updateEvents(value));
        });

        eventSelect.addEventListener('change', () => {
            const selected = events[Number(eventSelect.value)];
            if (selected) withSpinner(() => updateCapabilities(selected));
        });

        const resetElements = () => {
            stopSpinner();
            eventsRequest++;
            capabilitiesRequest++;
            clearEventSelect();
            clearDeviceExtras();
        };

        onFieldChange(typeField, () => {
            const type = typeField.value as DeviceType;
            // Node-RED's own change event on open doesn't change the type
            if (type === currentType) return;
            // rows the user hasn't touched move to the new type's defaults
            const untouched = isDefaultRows(
                getOutputProperties('device-outputs'),
                currentType,
            );
            currentType = type;

            const deviceId = device.value as string;
            event = getDevice(type);
            resetElements();
            if (deviceId) {
                withSpinner(() => updateEvents(deviceId));
            }
            if (untouched) {
                setOutputProperties(
                    'device-outputs',
                    defaultRows(type),
                    getExtraTypes(type),
                );
            } else {
                setOutputTypes('device-outputs', getExtraTypes(type));
            }

            showType(type);
        });

        /** The parts of the tray that only say or depend on the type. */
        const showType = (type: DeviceType) => {
            eventSelect.label = i18n(`ha-device.label.${type}`);
            const exposeRow = document
                .getElementById('node-input-exposeAsEntityConfig')
                ?.closest<HTMLElement>('div.form-row');
            show(exposeRow, type === DeviceType.Trigger);
        };

        const clearEventSelect = () => {
            events = [];
            loadedEvent = undefined;
            eventSelect.replaceChildren(
                new Option(
                    i18n(`ha-device.label.no_${typeField.value}s`),
                    '__NONE__',
                ),
            );
            eventSelect.value = '__NONE__';
            eventSelect.disabled = true;
        };

        const clearDeviceExtras = () => {
            extraFields.fields = [];
        };

        const updateEvents = async (
            deviceId: string,
            selected?: unknown,
            capabilities?: DeviceCapability[],
        ) => {
            const request = ++eventsRequest;
            capabilitiesRequest++;
            loadedEvent = undefined;
            if (!deviceId) {
                clearEventSelect();
                clearDeviceExtras();
                return;
            }

            const data: DeviceEvent[] = await event
                .getEventList(deviceId)
                .catch((err) => {
                    RED.notify(err);
                    return [];
                });
            if (request !== eventsRequest) return;

            if (data.length === 0) {
                clearEventSelect();
                clearDeviceExtras();
                return;
            }

            // ignore if selected device has already changed
            if (data[0].device_id !== device.value) return;

            const resources = await fetchResources(data);
            // a newer request or device change may have happened meanwhile
            if (request !== eventsRequest) return;
            if (data[0].device_id !== device.value) return;
            [translations, icons] = resources;

            events = data;
            eventSelect.replaceChildren(
                ...data.map((item, index) => {
                    const option = new Option(
                        localizeDeviceEvent(typeField.value, item),
                        index.toString(),
                    );
                    const path = getDomainIcon(icons, item.domain);
                    if (path) {
                        // serialized from the DOM, which escapes the path
                        option.dataset.icon =
                            haResources.renderHaIcon(path).outerHTML;
                    }
                    return option;
                }),
            );
            eventSelect.disabled = false;

            let selectedIndex = data.findIndex((item) =>
                haUtils.compareObjects(selected, item),
            );
            selectedIndex = selectedIndex === -1 ? 0 : selectedIndex;
            eventSelect.value = selectedIndex.toString();
            await updateCapabilities(data[selectedIndex], capabilities);
        };

        const updateCapabilities = async (
            selected: DeviceEvent,
            capabilities: DeviceCapability[] = [],
        ) => {
            const request = ++capabilitiesRequest;
            loadedEvent = undefined;
            const data = await event
                .getCapabilitiesList(selected)
                .catch((err) => {
                    RED.notify(err);
                    return undefined;
                });
            if (request !== capabilitiesRequest) return;

            // Without an answer there's nothing to save, so the stored
            // config is kept
            if (!data) {
                clearDeviceExtras();
                return;
            }
            // only an action has a message to read a field from
            extraFields.typed = typeField.value === DeviceType.Action;
            extraFields.value = capabilities;
            extraFields.fields = data as DeviceField[];
            loadedEvent = selected;
        };

        const restoreSavedConfig = async () => {
            resetElements();
            if (!currentServerId || currentServerId === SERVER_ADD) return;

            await withSpinner(() =>
                updateEvents(this.device, this.event, this.capabilities),
            );
        };

        const localizeDeviceEvent = (
            eventType: string,
            event: Record<string, any>,
        ) => {
            const translateKey = (type = 'type') =>
                `component.${event.domain}.device_automation.${eventType}_${type}.${event[type]}`;

            let desc =
                translations?.[translateKey()] ??
                (event.subtype
                    ? `"${event.subtype}" ${event.type}`
                    : event.type);

            const vars = {
                // Change {entity_name} to the friendly name of the entity
                entity_name: (): string => {
                    const unknown = `<${i18n('ha-device.label.unknown')}>`;
                    if (!event.entity_id) return unknown;
                    const serverId = serverField.value;
                    const entityRegistry = haData.getEntityFromRegistry(
                        serverId,
                        event.entity_id,
                    );
                    if (!entityRegistry) return unknown;
                    // If the entity registry has a name, use it
                    if (entityRegistry?.name) return entityRegistry.name;

                    const entity = haData.getEntity(
                        serverId,
                        entityRegistry.entity_id,
                    );

                    if (entity) {
                        // If the entity has a friendly name, use it. Otherwise, use the entity_id
                        return entity.attributes.friendly_name === undefined
                            ? entity.entity_id.replace(/_/g, ' ')
                            : (entity.attributes.friendly_name ?? '');
                    }

                    return (
                        entityRegistry.original_name || entityRegistry.entity_id
                    );
                },
                // Change {subtype} to the subtype of the event
                subtype: (): string =>
                    translations?.[translateKey('subtype')] || event.subtype,
            };
            const objKeys = Object.keys(vars) as (keyof typeof vars)[];
            for (const key of objKeys) {
                const str = `{${key}}`;
                if (desc.indexOf(str) !== -1) {
                    try {
                        const value = vars[key]();
                        desc = desc.replace(str, value);
                    } catch (e) {
                        notifyText(
                            i18nPlain('ha-device.error.event_translation', {
                                error: JSON.stringify(e),
                            }),
                        );
                    }
                }
            }

            return desc;
        };

        const getExtraTypes = (type: DeviceType) => {
            const extraTypes = {
                action: ['sentData'],
                trigger: ['eventData', 'triggerId'],
            };
            return extraTypes[type];
        };

        document.getElementById('dialog-form')?.prepend(ha.betaWarning(1467));
        setOutputProperties(
            'device-outputs',
            this.outputProperties,
            getExtraTypes(typeField.value as DeviceType),
        );

        insertSocialBar('device');

        showType(typeField.value as DeviceType);
        restoreSavedConfig();
    },
    oneditsave: function () {
        const event = getDevice(
            element<HTMLSelectElement>('node-input-deviceType').value,
        );

        // @ts-ignore - DefinitelyTyped is wrong
        this.inputs = event.inputCount;

        // Save device, trigger/action and capabilities together, and only once
        // they have loaded. Otherwise keep what's stored, so clicking Done
        // before loading finished (or after it failed) loses nothing.
        if (loadedEvent) {
            this.device = element<HaDeviceSelector>('ha-device')
                .value as string;
            this.event = loadedEvent;
            this.capabilities =
                element<HaDeviceFields>('ha-device-fields').value;
        }
        this.outputProperties = getOutputProperties('device-outputs');
    },
};

export default DeviceEditor;
