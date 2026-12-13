import { TypedInputTypes } from '../../const';
import { i18n } from '../i18n';
import { outputValueTypes } from '../output-value-types';
import { OutputProperty } from '../types';

const customOutputElement = '#custom-outputs';
let $outputs: JQuery<HTMLElement>;
let _extraTypes: string[] = [];

export function createOutputs(
    properties: OutputProperty[] = [],
    {
        element = customOutputElement,
        extraTypes = [],
    }: { element?: string; extraTypes?: string[] } = {},
) {
    $outputs = $(element);
    _extraTypes = extraTypes;

    $outputs.editableList({
        addButton: true,
        removable: true,
        sortable: true,
        height: 'auto',
        header: $('<div>').append(
            i18n('home-assistant.label.output_properties'),
        ),
        addItem: function (container, _, data: OutputProperty) {
            container.css({
                overflow: 'hidden',
                whiteSpace: 'nowrap',
            });
            const $row = $('<div />').appendTo(container);
            const propertyName = $('<input/>', {
                class: 'property-name',
                type: 'text',
            })
                .css('width', '30%')
                .appendTo($row)
                .typedInput({
                    types: [
                        TypedInputTypes.Message,
                        TypedInputTypes.Flow,
                        TypedInputTypes.Global,
                    ],
                });

            $('<div/>', { style: 'display:inline-block; padding:0px 6px;' })
                .text('=')
                .appendTo($row);

            const propertyValue = $('<input/>', {
                class: 'property-value',
                type: 'text',
            })
                .css('width', 'calc(70% - 30px)')
                .appendTo($row)
                .typedInput({
                    default: TypedInputTypes.String,
                    types: outputValueTypes(_extraTypes),
                });

            if (data.property) {
                propertyName.typedInput('value', data.property);
            }
            if (data.propertyType) {
                propertyName.typedInput('type', data.propertyType);
            }

            if (data.value) {
                propertyValue.typedInput('value', data.value);
            }
            if (data.valueType) {
                propertyValue.typedInput('type', data.valueType);
            }
        },
    });
    $outputs.editableList('addItems', properties as any[]);
}

export function getOutputs() {
    const outputList = $(customOutputElement).editableList('items');
    const outputs: OutputProperty[] = [];
    outputList.each(function () {
        const $property = $(this).find('.property-name');
        const $value = $(this).find('.property-value');
        const property = $property.typedInput('value');
        const propertyType = $property.typedInput('type');
        const value = $value.typedInput('value');
        const valueType = $value.typedInput('type');
        outputs.push({
            property,
            propertyType,
            value,
            valueType,
        });
    });

    return outputs;
}

export function empty() {
    $outputs.empty();
}

export function loadData(data: OutputProperty[]) {
    $outputs.editableList('empty');
    $outputs.editableList('addItems', data);
}

export function setTypes(types: string[]) {
    _extraTypes = types;
}

export function validate(value: string): boolean {
    return (
        value === undefined ||
        (Array.isArray(value) &&
            !value.some((output) => output.property.length === 0))
    );
}
