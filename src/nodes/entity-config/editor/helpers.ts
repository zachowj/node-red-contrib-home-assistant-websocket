import { EditorRED } from 'node-red';

import { EntityType } from '../../../const';
import {
    companionReleasesLink,
    ENTITY_ID_MIN_INTEGRATION_VERSION,
    isIntegrationOlderThan,
    onIntegrationVersion,
} from '../../../editor/exposenode';
import type { HaConfigOption } from './data';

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

const createEditableList = (id: string) => {
    const $list = $('<ha-ws-editable-list />', { id });
    const $div = $('<div />', {
        style: 'width: 70%;display: inline-block;',
    }).append($list);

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
    data.values.forEach((value: string) => {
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

const OBJECT_ID_PATTERN = /^[a-z0-9_]+$/;

// Blank is valid: Home Assistant then derives the entity ID from the friendly
// name. Only an empty string is blank; whitespace is invalid.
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

// Older companions ignore object_id; warn but never block saving
const createObjectIdCompanionHint = ($input: JQuery) => {
    const $hint = $('<div />', {
        id: 'objectIdCompanionAlert',
        class: 'ui-state-error ha-alert-box',
        style: 'margin-top: 6px;',
    }).append(
        $('<span />', {
            text: RED._(`${localePath}.object_id_companion_alert`, {
                version: ENTITY_ID_MIN_INTEGRATION_VERSION,
            }),
        }),
        $('<br />'),
        companionReleasesLink(),
    );
    const $server = $('#node-config-input-server');
    const updateHint = () => {
        $hint.toggle(
            ($input.val() as string) !== '' &&
                isIntegrationOlderThan(
                    ENTITY_ID_MIN_INTEGRATION_VERSION,
                    $server.val() as string | undefined,
                ),
        );
    };
    $input.on('input', updateHint);
    // Rows are rebuilt on entity type change, so replace the old handlers
    $server.off('change.objectIdHint').on('change.objectIdHint', updateHint);
    onIntegrationVersion('objectIdHint', (serverId) => {
        if (serverId === $server.val()) {
            updateHint();
        }
    });
    updateHint();

    return $hint;
};

const createObjectIdField = (
    id: string,
    value: string,
    data: { id: string },
    $name: JQuery,
) => {
    const $prefix = $('<span />', {
        class: 'ha-object-id-prefix',
        text: `${getSelectedEntityType()}.`,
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

    return [$field, $help, createObjectIdCompanionHint($input)];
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

    units.forEach((value: string) => {
        $('<option />', {
            value,
            text: value,
            selected: value === selectedValue,
        }).appendTo($select);
    });

    return $select;
};

/**
 * @param $name - The friendly name input, which the entity ID row takes its
 * placeholder from
 */
export const createRow = (
    value: any,
    data: HaConfigOption,
    $name: JQuery = $(),
) => {
    const id = `ha-config-${data.id}`;
    const $row = $('<div />', {
        class: 'form-row ha-config-row',
        'data-type': data.type,
        'data-property': data.id,
    });

    const labelText = RED._(`${localePath}.${data.id}`);

    const $label = $('<label>', { for: id }).text(labelText);
    if (data.type !== 'editableList') {
        $row.append($label, ' ');
    }

    switch (data.type) {
        case 'date':
            $row.append(createDate(id, value, data));
            break;
        case 'datetime':
            $row.append(createDateTime(id, value, data));
            break;
        case 'editableList':
            $row.append(createEditableList(id));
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

/**
 * Show the current value under each field that an update-config node has
 * changed, as the field itself only has the editor's value
 */
export const showRuntimeValues = (
    runtimeConfig: Record<string, unknown>,
    getEditorValue: (id: string) => unknown,
) => {
    $('.ha-config-runtime-value').remove();
    $('.ha-config-row').each(function () {
        const $row = $(this);
        const id = $row.data('property') as string;
        const value = runtimeConfig[id];
        if (
            value === undefined ||
            JSON.stringify(value) === JSON.stringify(getEditorValue(id))
        ) {
            return;
        }
        const text = Array.isArray(value) ? value.join(', ') : String(value);
        $('<div />', {
            class: 'form-tips ha-config-runtime-value',
            style: 'margin-top: 6px;',
            text: `${RED._(`${localePath}.current_value`)} ${text}`,
        }).appendTo($row);
    });
};

type EntityTypeSelector = 'entityConfig' | 'exposeAsEntityConfig';

// The type for the entity config being added, until its tray takes it
let savedEntityType: EntityType | undefined;

export const saveEntityType = (
    type: EntityType,
    selector: EntityTypeSelector = 'entityConfig',
) => {
    $(`#node-input-btn-${selector}-add`).on('click', function () {
        savedEntityType = type;
    });
};

/**
 * Applies the type saved by the node the config is being added from
 * @returns Whether there was one
 */
export const setEntityType = (): boolean => {
    if (!savedEntityType) return false;
    $('#node-config-input-entityType').val(savedEntityType);
    savedEntityType = undefined;
    return true;
};
