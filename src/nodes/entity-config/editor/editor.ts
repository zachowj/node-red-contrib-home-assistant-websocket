import '@ha-websocket/editor-components/components/NREditableList/NREditableList';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { EntityType, NodeType } from '../../../const';
import { element } from '../../../editor/element';
import ha, { NodeCategory } from '../../../editor/ha';
import { i18n } from '../../../editor/i18n';
import {
    defaultHaConfigOptions,
    HaConfigOption,
    haConfigOptions,
} from './data';
import {
    createRow,
    getSelectedEntityType,
    isValidObjectId,
    setEntityType,
    showRuntimeValues,
} from './helpers';

declare const RED: EditorRED;

type HaConfig = {
    property: string;
    value: string | number | string[];
};

interface EntityConfigEditorNodeProperties extends EditorNodeProperties {
    version: number;
    server: string;
    deviceConfig: string;
    entityType: string;
    haConfig: HaConfig[];
    resend: boolean;
    persistConfig: boolean;
    debugEnabled: boolean;
}

const findProperty = (haConfig: HaConfig[], property: string) =>
    haConfig.find((c) => c.property === property)?.value;

const rows: Record<string, string[]> = {
    binary_sensor: ['resend'],
    sensor: ['resend'],
};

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
                const haConfig = v as unknown as HaConfig[];
                const objectId = findProperty(haConfig, 'object_id');
                if (
                    typeof objectId === 'string' &&
                    !isValidObjectId(objectId)
                ) {
                    return false;
                }
                // Options are required for select entity types
                if (getSelectedEntityType() === 'select') {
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

        if (!this.deviceConfig) {
            $('#node-config-input-deviceConfig').val('_ADD_');
        }

        // The type is only shown for a new config, which isn't in the flow yet,
        // when the node it's added from doesn't decide the type. Another type
        // would be a different entity in Home Assistant.
        const isTypeSet = setEntityType();
        $('#entity-type-row').toggle(!isTypeSet && !RED.nodes.node(this.id));

        const $container = $('#ha-config-rows');
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const self = this;
        let runtimeConfig: Record<string, unknown> = {};
        const updateRuntimeValues = () =>
            showRuntimeValues(runtimeConfig, (id) =>
                findProperty(self.haConfig, id),
            );
        // A new config isn't in the flow yet, so nothing has changed it
        if (RED.nodes.node(this.id)) {
            $.getJSON(`homeassistant/runtimeConfig/${this.id}`).done(
                (config) => {
                    runtimeConfig = config ?? {};
                    updateRuntimeValues();
                },
            );
        }
        $('#node-config-input-entityType').on('change', function () {
            const value = $(this).val() as keyof typeof haConfigOptions;
            $('.ha-config-row').remove();

            // Show/hide rows optional-row based on the rows map
            $('#node-config-dialog-edit-form .ha-optional-row').each(
                function () {
                    const $this = $(this);
                    const id = $this.attr('id');
                    if (id && $this.hasClass('ha-optional-row')) {
                        $this.toggle(
                            rows[value]?.includes(id.replace(/-row$/, '')),
                        );
                    }
                },
            );

            const mergedOptions: HaConfigOption[] = [
                ...defaultHaConfigOptions,
                ...(haConfigOptions[value] ?? []),
            ];
            mergedOptions.forEach((o) => {
                const val = findProperty(self.haConfig, o.id) ?? '';

                $container.append(createRow(val, o, $('#ha-config-name')));
                if (o.type === 'editableList') {
                    const list = element<NREditableList<string>>(
                        `ha-config-${o.id}`,
                    );
                    list.label = i18n('ha-entity-config.data.label.options');
                    list.sortable = true;
                    list.createItem = () => '';
                    list.renderItem = (value, _index, update) =>
                        html`<input
                            type="text"
                            aria-label=${i18n(
                                'ha-entity-config.data.label.option',
                            )}
                            .value=${value}
                            @input=${(event: Event) =>
                                update(
                                    (event.target as HTMLInputElement).value,
                                )}
                        />`;
                    list.value = Array.isArray(val)
                        ? [...val]
                        : Array.isArray(o.values)
                          ? [...o.values]
                          : [];
                }
            });

            // Sensor/number node changes unit of measurement based on the selected device class
            if (value === EntityType.Number || value === EntityType.Sensor) {
                $('#ha-config-device_class').on('change', function () {
                    const val =
                        findProperty(self.haConfig, 'unit_of_measurement') ??
                        '';

                    const values =
                        mergedOptions.find(
                            (i) => i.id === 'unit_of_measurement',
                        )?.values ?? [];

                    $('#ha-config-unit_of_measurement')
                        .parent()
                        .replaceWith(
                            createRow(val, {
                                id: 'unit_of_measurement',
                                type: 'unit_of_measurement',
                                values,
                            }),
                        );
                    updateRuntimeValues();
                });
            }
            updateRuntimeValues();
        });
    },
    oneditsave: function () {
        const haConfig: HaConfig[] = [];
        $('.ha-config-row').each(function () {
            const $this = $(this);
            const type = $this.data('type');
            switch (type) {
                case 'datetime':
                case 'date': {
                    const id = $this.find('input').data('property') as string;
                    const value = $this.find('input').val() as string;
                    if (value === '') return;
                    const date = new Date(value);
                    haConfig.push({ property: id, value: date.toISOString() });
                    break;
                }
                case 'editableList': {
                    const id = $this.data('property') as string;
                    const options = element<NREditableList<string>>(
                        `ha-config-${id}`,
                    ).value;
                    haConfig.push({
                        property: id,
                        value: [...options],
                    });
                    break;
                }
                case 'number': {
                    const id = $this.find('input').data('property') as string;
                    const text = $this.find('input').val() as string;
                    const value = text.length ? Number(text) : '';
                    haConfig.push({ property: id, value });
                    break;
                }
                case 'object_id':
                case 'string': {
                    const id = $this.find('input').data('property') as string;
                    const value = $this.find('input').val() as string;
                    haConfig.push({ property: id, value });
                    break;
                }
                case 'select': {
                    const $select = $this.find('select');
                    const id = $select.data('property') as string;
                    const value = $select.val() as string;
                    haConfig.push({ property: id, value });
                    break;
                }
                case 'unit_of_measurement': {
                    const $ele = $this.find('select, input');
                    const id = $ele.data('property') as string;
                    const value = $ele.val() as string;
                    haConfig.push({ property: id, value });
                    break;
                }
            }
        });
        this.haConfig = haConfig;
    },
};

export default EntityConfigEditor;
