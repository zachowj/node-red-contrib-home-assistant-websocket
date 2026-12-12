import { EditorRED } from 'node-red';

import { EntityType } from '../../../const';
import { isIntegrationOlderThan } from '../../../editor/exposenode';
import type { HaConfigOptionType } from './data';

declare const RED: EditorRED;

const packageName = 'node-red-contrib-home-assistant-websocket/all:';
const localePath = `${packageName}ha-entity-config.data.label`;

const createDate = (
    id: string,
    value: string,
    data: { id: any; type?: any },
) => {
    return $('<input />', {
        type: 'date',
        name: 'value',
        value,
        id,
        'data-property': data.id,
    });
};

const createDateTime = (
    id: string,
    value: string,
    data: { id: any; type?: any },
) => {
    // Convert ISO format date to local datetime
    const date = new Date(value);
    const pad = (n: number) => (n < 10 ? '0' + n : n);
    const dateString = value
        ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
              date.getDate(),
          )}T${pad(date.getHours())}:${pad(date.getMinutes())}`
        : '';

    return $('<input />', {
        type: 'datetime-local',
        name: 'value',
        value: dateString,
        id,
        'data-property': data.id,
    });
};

const createEditableList = (id: string, data: any[], defaults: any[]) => {
    const $list = $('<ol />', { id });
    const $div = $('<div />', {
        style: 'width: 70%;display: inline-block;',
    }).append($list);
    $list.editableList({
        addButton: true,
        removable: true,
        sortable: true,
        height: 'auto',
        addItem: function (container, _, data: string) {
            $('<input />', {
                type: 'text',
                value: typeof data === 'string' ? data : '',
                style: 'width: 95%',
            }).appendTo(container);
        },
    });
    // Use data from config if available, otherwise use defaults
    $list.editableList('addItems', Array.isArray(data) ? data : defaults);

    return $div;
};

const createInput = (
    id: string,
    value: string,
    data: { id: any; type?: any },
) => {
    return $('<input />', {
        type: 'text',
        name: 'value',
        value,
        id,
        'data-property': data.id,
    }).attr('autocomplete', 'off');
};

const createNumber = (
    id: string,
    value: string,
    data: { id: any; type?: any },
) => {
    return $('<input />', {
        type: 'number',
        name: 'value',
        value,
        id,
        'data-property': data.id,
    }).attr('autocomplete', 'off');
};

const createSelect = (
    id: string,
    selectedValue: string,
    data: { id: string; type?: any; values?: any },
) => {
    const $select = $('<select />', {
        name: 'value',
        id,
        style: 'width: 70%',
        'data-property': data.id,
    });
    const i18n = `${localePath}.${data.id}_options`;
    data.values.forEach((value) => {
        $('<option />', {
            value,
            text: value ? RED._(`${i18n}.${value}`) : '',
            selected: value === selectedValue,
        }).appendTo($select);
    });
    return $select;
};

export const getSelectedEntityType = () =>
    $('#node-config-input-entityType').val() as string;

// First companion release that reads object_id from the discovery config
export const OBJECT_ID_MIN_COMPANION_VERSION = '5.2.0';

const OBJECT_ID_PATTERN = /^[a-z0-9_]+$/;

// Blank is valid: Home Assistant then derives the entity ID from the friendly name
export const isValidObjectId = (value: string) =>
    value === '' || OBJECT_ID_PATTERN.test(value);

// Close to Home Assistant's slugify, for the placeholder only
const slugify = (text: string) =>
    text
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['"]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');

const createObjectIdField = (
    id: string,
    value: string,
    data: { id: any; type?: any },
    $name: JQuery,
) => {
    const entityType = getSelectedEntityType();
    const $prefix = $('<span />', {
        class: 'ha-object-id-prefix',
        text: `${entityType}.`,
        style: 'margin-right: 2px; white-space: nowrap;',
    });
    const $input = createInput(id, value, data).css({
        flex: '1',
        width: 'auto',
        minWidth: 0,
    });
    const validate = () => {
        $input.toggleClass(
            'input-error',
            !isValidObjectId($input.val() as string),
        );
    };
    $input.on('input', validate);
    validate();

    const updatePlaceholder = () => {
        $input.attr('placeholder', slugify(($name.val() as string) ?? ''));
    };
    $name.on('input', updatePlaceholder);
    updatePlaceholder();

    const $field = $('<div />', {
        style: 'display: inline-flex; align-items: center; width: 70%;',
    }).append($prefix, $input);
    const $help = $('<div />', {
        class: 'form-tips',
        style: 'margin-top: 6px;',
        text: RED._(`${localePath}.object_id_help`),
    });

    // Older companions ignore object_id; warn but never block saving
    const $hint = $('<div />', {
        id: 'objectIdCompanionAlert',
        class: 'ui-state-error ha-alert-box',
        style: 'margin-top: 6px;',
    }).append(
        $('<span />', {
            text: RED._(`${localePath}.object_id_companion_alert`, {
                version: OBJECT_ID_MIN_COMPANION_VERSION,
            }),
        }),
        ' ',
        $('<a />', {
            href: 'https://github.com/zachowj/hass-node-red',
            target: '_blank',
            rel: 'noopener noreferrer',
            text: 'hass-node-red',
        }),
    );
    const $server = $('#node-config-input-server');
    const updateHint = () => {
        const objectId = (($input.val() as string) ?? '').trim();
        $hint.toggle(
            objectId !== '' &&
                isIntegrationOlderThan(
                    OBJECT_ID_MIN_COMPANION_VERSION,
                    $server.val() as string | undefined,
                ),
        );
    };
    $input.on('input', updateHint);
    // Rows are rebuilt on entity type change, so replace the old handler
    $server.off('change.objectIdHint').on('change.objectIdHint', updateHint);
    updateHint();

    return [$field, $help, $hint];
};

export const createUnitOfMeasurement = (
    id: string,
    selectedValue: string,
    data: { id: string; type?: any; values?: any },
) => {
    const deviceClass = $('#ha-config-device_class').val() as string;
    const units = data.values[deviceClass];
    if (deviceClass === '' || units === null) {
        return createInput(id, selectedValue, data);
    }

    const $select = $('<select />', {
        name: 'value',
        id,
        style: 'width: 70%',
        'data-property': data.id,
    });

    units.forEach((value) => {
        $('<option />', {
            value,
            text: value,
            selected: value === selectedValue,
        }).appendTo($select);
    });

    return $select;
};

export interface CreateRowContext {
    // The friendly name input, which the entity ID row takes its placeholder from
    $name?: JQuery;
}

export const createRow = (
    value: any,
    data: { id: string; type: HaConfigOptionType; values?: any },
    { $name = $() }: CreateRowContext = {},
) => {
    const id = `ha-config-${data.id}`;
    const $row = $('<div />', {
        class: 'form-row ha-config-row',
        'data-type': data.type,
    });

    const labelText = RED._(`${localePath}.${data.id}`);

    const $label = $('<label>', { for: id }).text(labelText);
    $row.append($label, ' ');

    switch (data.type) {
        case 'date':
            $row.append(createDate(id, value, data));
            break;
        case 'datetime':
            $row.append(createDateTime(id, value, data));
            break;
        case 'editableList':
            $label.css({ verticalAlign: 'top' });
            $row.append(createEditableList(id, value, data.values));
            break;
        case 'number':
            $row.append(createNumber(id, value, data));
            break;
        case 'select':
            $row.append(createSelect(id, value, data));
            break;
        case 'unit_of_measurement': {
            $row.append(createUnitOfMeasurement(id, value, data));
            break;
        }
        case 'string':
            $row.append(createInput(id, value, data));
            break;
        case 'object_id':
            $row.append(...createObjectIdField(id, value, data, $name));
            break;
    }

    return $row;
};

type EntityTypeSelector = 'entityConfig' | 'exposeAsEntityConfig';

export const saveEntityType = (
    type: EntityType,
    selector: EntityTypeSelector = 'entityConfig',
) => {
    // For Node-RED 4.0+
    $(`#node-input-btn-${selector}-add`).on('click', function () {
        $('body').data('haEntityType', type);
    });
    // For Node-RED proir to 4.0
    // TODO: Remove this when Node-RED 4.0 is the minimum version
    $(`#node-input-lookup-${selector}`).on('click', function () {
        if ($(`#node-input-${selector}`).val() === '_ADD_') {
            $('body').data('haEntityType', type);
        }
    });
};

export const setEntityType = () => {
    const type = $('body').data('haEntityType');
    if (type) {
        $('#node-config-input-entityType').val(type);
        $('body').data('haEntityType', null);
    }
};
