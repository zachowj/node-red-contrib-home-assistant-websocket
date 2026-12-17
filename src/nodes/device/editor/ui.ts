import { DeviceCapabilityType } from '../../../const';
import { i18n as haI18n } from '../../../editor/i18n';

const SUPPORTED_SELECTORS = new Set<string>([
    DeviceCapabilityType.Boolean,
    DeviceCapabilityType.Duration,
    DeviceCapabilityType.Number,
    DeviceCapabilityType.Select,
    DeviceCapabilityType.Text,
]);
const DURATION_UNITS = ['hours', 'minutes', 'seconds'] as const;

function resolveField(field: Record<string, any>) {
    if (field.type) {
        return {
            kind: field.type as string,
            config: field,
            unsupported: false,
        };
    }
    const selectorType =
        field.selector && typeof field.selector === 'object'
            ? Object.keys(field.selector)[0]
            : undefined;
    if (!selectorType) {
        return { kind: undefined, config: field, unsupported: true };
    }
    const supported = SUPPORTED_SELECTORS.has(selectorType);
    return {
        kind: supported ? selectorType : `selector: ${selectorType}`,
        config: field.selector[selectorType] ?? {},
        unsupported: !supported,
    };
}

function createLabel(name: string, id: string) {
    return `<label for="${id}">${name.replace(/_/g, ' ')}</label>`;
}

export function createDeviceExtraFields(
    fields: any[] = [],
    capabilities: any[] = [],
) {
    const elements: JQuery[] = [];
    fields.forEach((field) => {
        const selectedCapabilities = capabilities.find(
            (i) => i.name === field.name,
        );
        const { kind, config, unsupported } = resolveField(field);
        switch (unsupported ? undefined : kind) {
            case 'boolean': {
                elements.push(createDeviceBoolean(field, selectedCapabilities));
                break;
            }
            case 'float': {
                const element = createDeviceFloat(field, selectedCapabilities);
                elements.push($(element));
                break;
            }
            case 'integer': {
                const element = createDeviceInteger(
                    field,
                    selectedCapabilities,
                );
                elements.push(element);
                break;
            }
            case 'positive_time_period_dict': {
                const element = createDeviceDuration(
                    field,
                    selectedCapabilities,
                );
                elements.push($(element));
                break;
            }
            case 'duration': {
                elements.push(
                    createSelectorDuration(field, selectedCapabilities),
                );
                break;
            }
            case 'number': {
                elements.push(
                    createSelectorNumber(field, selectedCapabilities, config),
                );
                break;
            }
            case 'select': {
                elements.push(
                    createDeviceSelect(field, selectedCapabilities, config),
                );
                break;
            }
            case 'string':
            case 'text': {
                elements.push(
                    createDeviceString(field, selectedCapabilities, config),
                );
                break;
            }
            default: {
                const text = haI18n('ha-device.error.unknown_field_type', {
                    type: kind ?? '',
                });
                const element = createDeviceError(text, {
                    type: kind,
                });
                elements.push($(element));
            }
        }
    });

    return elements;
}

function createDeviceBoolean(field: any, store: any) {
    const id = `deviceExtra-${field.name}`;
    const checked =
        store?.value !== undefined
            ? Boolean(store.value)
            : Boolean(field.default);
    const $input = $('<input>', { type: 'checkbox', id, checked });

    return wrapWithRow($(createLabel(field.name, id)).add($input));
}

function createDeviceFloat(field: any, store: any) {
    const id = `deviceExtra-${field.name}`;
    const value = store ? store.value : '';
    let html = `
        ${createLabel(field.name, id)}
        <input type="text" id="${id}" value="${value}"/>        
        `;
    if (field.description && field.description.suffix) {
        html += `<span>${field.description.suffix}</span>`;
    }

    return wrapWithRow(html);
}

function createDeviceInteger(field: any, store: any) {
    const id = `deviceExtra-${field.name}`;
    const value = store ? store.value : '';
    const $elements = $(`
        ${createLabel(field.name, id)}
        <div class="range-row">
            <input type="checkbox" />
            <input type="range" id="${id}" max="${field.valueMax}" min="${
                field.valueMin ?? 0
            }" value="${value}" />
            <input type="text" value="${value}" />
        </div>
        `);
    const $checkbox = $elements.find('input[type="checkbox"]');
    const $range = $elements.find('input[type="range"]');
    const $text = $elements.find('input[type="text"]');
    if (field.optional === false || store?.value !== undefined) {
        $checkbox.prop('checked', true);
    }
    if (field.optional === false) {
        $checkbox.hide();
    }
    $checkbox
        .on('change', () => {
            $range
                .prop('disabled', !$checkbox.prop('checked'))
                .trigger('change');
            $text.prop('disabled', !$checkbox.prop('checked'));
        })
        .trigger('change');
    $range
        .on('change input', () => {
            $text.val($range.val() as string);
        })
        .trigger('change');
    $text.on('keyup change', () => {
        const val = $text.val() as string;
        if (val.length > 0) {
            const num = Number(val);
            if (num < field.valueMin) $text.val(field.valueMin);
            if (num > field.valueMax) $text.val(field.valueMax);
            $range.val($text.val() as string);
        }
    });

    return wrapWithRow($elements);
}

function createDeviceDuration(field: Record<string, any>, store: any) {
    const id = `deviceExtra-${field.name}`;
    const value = store ? store.value : '';
    const selected = (unit: string) =>
        store && unit === store.unit ? 'selected' : '';
    const namespace = 'ha-device.label';
    const i18n = {
        seconds: haI18n(`${namespace}.seconds`),
        minutes: haI18n(`${namespace}.minutes`),
        hours: haI18n(`${namespace}.hours`),
    };
    const html = `
        ${createLabel(field.name, id)}
        <input type="text" id="${id}" value="${value}"/>
        <select id="${id}Units">
            <option value="seconds" ${selected('seconds')}>${
                i18n.seconds
            }</option>
            <option value="minutes" ${selected('minutes')}>${
                i18n.minutes
            }</option>
            <option value="hours" ${selected('hours')}>${i18n.hours}</option>
        </select>`;
    return wrapWithRow(html);
}

function createSelectorNumber(
    field: any,
    store: any,
    config: Record<string, any>,
) {
    const id = `deviceExtra-${field.name}`;
    const initial = store?.value ?? field.default ?? '';
    const $input = $('<input>', { type: 'number', id, value: String(initial) });
    for (const attr of ['min', 'max', 'step'] as const) {
        if (config[attr] !== undefined) $input.attr(attr, String(config[attr]));
    }
    const $row = $(createLabel(field.name, id)).add($input);
    return wrapWithRow(
        config.unit_of_measurement
            ? $row.add($('<span>', { text: config.unit_of_measurement }))
            : $row,
    );
}

function createSelectorDuration(field: any, store: any) {
    const id = `deviceExtra-${field.name}`;
    const initial = (store?.value ?? field.default ?? {}) as Record<
        string,
        number
    >;
    const $box = $('<div>', {
        id,
        style: 'display: flex; align-items: center; gap: 4px;',
    });
    for (const unit of DURATION_UNITS) {
        $box.append(
            $('<input>', {
                type: 'number',
                id: `${id}-${unit}`,
                min: '0',
                style: 'flex: 1; min-width: 0;',
                value: initial[unit] !== undefined ? String(initial[unit]) : '',
            }),
            $('<span>', { text: haI18n(`ha-device.label.${unit}`) }),
        );
    }
    return wrapWithRow($(createLabel(field.name, id)).add($box));
}

function normalizeSelectOptions(options: unknown[] = []) {
    return options.map((opt) => {
        if (Array.isArray(opt)) {
            return { value: String(opt[0]), label: String(opt[1] ?? opt[0]) };
        }
        if (opt && typeof opt === 'object' && 'value' in opt) {
            const o = opt as { value: unknown; label?: unknown };
            return {
                value: String(o.value),
                label: String(o.label ?? o.value),
            };
        }
        return { value: String(opt), label: String(opt) };
    });
}

function createDeviceSelect(
    field: Record<string, any>,
    store: Record<string, any> | undefined,
    config: Record<string, any> = {},
) {
    const id = `deviceExtra-${field.name}`;
    const options = normalizeSelectOptions(
        config.options ?? field.options ?? [],
    );
    const initial = store?.value ?? field.default;

    if (!config.multiple && config.custom_value) {
        const $input = $('<input>', {
            type: 'text',
            id,
            list: `${id}-list`,
            value: initial !== undefined ? String(initial) : '',
        });
        const $datalist = $('<datalist>', { id: `${id}-list` }).append(
            options.map((o) =>
                $('<option>', { value: o.value, text: o.label }),
            ),
        );
        return wrapWithRow(
            $(createLabel(field.name, id)).add($input).add($datalist),
        );
    }

    const selected = new Set(
        Array.isArray(initial)
            ? initial.map(String)
            : initial !== undefined && initial !== ''
              ? [String(initial)]
              : [],
    );
    const $select = $('<select>', { id, multiple: Boolean(config.multiple) });
    if (
        !config.multiple &&
        field.selector &&
        field.optional &&
        field.default === undefined
    ) {
        $select.append($('<option>', { value: '', text: '' }));
    }
    const seen = new Set<string>();
    for (const o of options) {
        seen.add(o.value);
        $select.append(
            $('<option>', {
                value: o.value,
                text: o.label,
                selected: selected.has(o.value),
            }),
        );
    }
    for (const val of selected) {
        if (!seen.has(val)) {
            $select.append(
                $('<option>', { value: val, text: val, selected: true }),
            );
        }
    }

    if (config.multiple && config.custom_value) {
        const $custom = $('<input>', {
            type: 'text',
            style: 'flex: 1; min-width: 0;',
        });
        const add = () => {
            const val = ($custom.val() as string).trim();
            if (!val) return;
            const $hit = $select
                .find('option')
                .filter((_, el) => (el as HTMLOptionElement).value === val);
            if ($hit.length) $hit.prop('selected', true);
            else
                $select.append(
                    $('<option>', { value: val, text: val, selected: true }),
                );
            $custom.val('');
        };
        const $btn = $('<button>', {
            type: 'button',
            class: 'red-ui-button',
            text: '+',
        }).on('click', add);
        $custom.on('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                add();
            }
        });
        const $wrap = $('<div>', {
            style: 'display: flex; flex-direction: column; gap: 4px;',
        }).append(
            $select.css('width', '100%'),
            $('<div>', { style: 'display: flex; gap: 4px;' }).append(
                $custom,
                $btn,
            ),
        );
        return wrapWithRow($(createLabel(field.name, id)).add($wrap));
    }

    return wrapWithRow($(createLabel(field.name, id)).add($select));
}

function createDeviceString(
    field: Record<string, any>,
    store: Record<string, any> | undefined,
    config: Record<string, any> = {},
) {
    const id = `deviceExtra-${field.name}`;
    const initial = store?.value ?? field.default ?? '';
    const $input = $(config.multiline ? '<textarea>' : '<input>', {
        id,
        ...(config.multiline ? {} : { type: 'text' }),
    }).val(String(initial));
    const $row = $(createLabel(field.name, id)).add($input);
    return wrapWithRow(
        config.suffix ? $row.add($('<span>', { text: config.suffix })) : $row,
    );
}

function createDeviceError(text: string, opts: any = {}) {
    const html = `<label class="error"><i class="fa fa-exclamation-triangle"></i> Error</label>${text} -- <a href="https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues/new?title=[Device Node] Unknown extra type: ${
        opts.type
    }" target="_blank"> ${haI18n('ha-device.error.report')}</a>`;
    // text and a link, not a label and its control
    return wrapWithRow(html, ['deviceExtra']);
}

function wrapWithRow(ele: JQuery, cls?: string[]): JQuery;
function wrapWithRow(ele: string, cls?: string[]): string;
function wrapWithRow(
    ele: unknown,
    cls: string[] = ['deviceExtra', 'ha-full-width'],
): unknown {
    if (ele instanceof $) {
        return $(`<div class="form-row ${cls.join(' ')}"></div>`).append(
            ele as JQuery,
        );
    }
    return `<div class="form-row ${cls.join(' ')}">${ele}</div>`;
}

export function getCapabilities(capabilities: any[] = []) {
    const properties = capabilities.reduce((acc, item) => {
        const { kind, unsupported } = resolveField(item);
        if (unsupported || !kind) return acc;
        const id = `deviceExtra-${item.name}`;
        const value = $(`#${id}`).val();
        switch (kind) {
            case 'boolean':
                acc.push({
                    name: item.name,
                    type: kind,
                    value: $(`#${id}`).is(':checked'),
                });
                break;
            case 'float':
            case 'number':
            case 'positive_time_period_dict':
                if (
                    typeof value === 'string' &&
                    value.length &&
                    !isNaN(Number(value))
                ) {
                    const cap = {
                        name: item.name,
                        type: kind,
                        value: Number(value),
                        ...(kind === 'positive_time_period_dict'
                            ? { unit: $(`#${id}Units`).val() }
                            : {}),
                    };
                    acc.push(cap);
                }
                break;
            case 'integer': {
                const $sel = $<HTMLSelectElement>(`#${id}`);
                const checked = $sel
                    .siblings('input[type="checkbox"]')
                    .prop('checked');
                if (
                    checked &&
                    typeof value === 'string' &&
                    value.length &&
                    !isNaN(Number(value))
                ) {
                    const cap = {
                        name: item.name,
                        type: kind,
                        value: Number(value),
                    };
                    acc.push(cap);
                }
                break;
            }
            case 'duration': {
                const duration: Record<string, number> = {};
                for (const unit of DURATION_UNITS) {
                    const raw = $(`#${id}-${unit}`).val() as string;
                    if (raw?.length && !isNaN(Number(raw))) {
                        duration[unit] = Number(raw);
                    }
                }
                if (Object.keys(duration).length) {
                    acc.push({ name: item.name, type: kind, value: duration });
                }
                break;
            }
            case 'select':
                if (Array.isArray(value) ? value.length : Boolean(value)) {
                    acc.push({
                        name: item.name,
                        type: kind,
                        value,
                    });
                }
                break;
            case 'string':
            case 'text':
                if (typeof value === 'string' && value.length) {
                    acc.push({
                        name: item.name,
                        type: kind,
                        value,
                    });
                }
                break;
        }

        return acc;
    }, []);

    return properties;
}
