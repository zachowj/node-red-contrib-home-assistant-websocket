import { IdSelectorType } from '../../../common/const';
import { SlimHassEntity } from '../../../types/home-assistant';
import * as haServer from '../../haserver';
import { i18n } from '../../i18n';
import { createRow } from './elements';
import { createSelectOptions } from './virtual-select';

interface EditableListButton {
    label: string;
    icon: string;
    class: string;
    click: (evt: any) => void;
}
export type EntitySelectorType =
    IdSelectorType.Entity | IdSelectorType.Substring | IdSelectorType.Regex;

export default class IdSelector {
    #$element: JQuery<HTMLElement>;
    #headerText: string;
    #types: EntitySelectorType[];
    #entities: SlimHassEntity[];

    constructor({
        types,
        element,
        headerText,
    }: {
        types: EntitySelectorType[];
        element: string;
        headerText: string;
    }) {
        this.#types = types;
        this.#$element = $(element);
        this.#headerText = headerText;
        this.#entities = haServer.getEntities();

        this.init();
    }

    #createAddButton(type: EntitySelectorType) {
        const button: EditableListButton = {
            label: i18n(
                `home-assistant.component.id-selector.label.add-button.${type}`,
            ),
            icon: 'fa fa-plus',
            class: 'red-ui-editableList-add',
            click: () => {
                this.#$element.editableList('addItem', { type });
            },
        };

        return button;
    }

    #createAddButtons() {
        const buttons: EditableListButton[] = this.#types.map((type) =>
            this.#createAddButton(type),
        );

        return buttons;
    }

    init() {
        this.#$element.addClass('id-selector');
        this.#$element.editableList({
            addButton: false,
            height: 'auto',
            header: $('<div>').append(this.#headerText),
            addItem: ($container: JQuery<HTMLElement>, _, data: any) => {
                const $elements = createRow(
                    this.#$element,
                    $container,
                    data.type,
                    data.value,
                    this.#entities,
                );
                $elements.forEach((element) => $container.append(element));
            },
            // @ts-expect-error - editableList is not recognized
            buttons: this.#createAddButtons(),
        });
    }

    addId(type: EntitySelectorType, id: string) {
        this.#$element.editableList('addItem', { type, value: id });
    }

    refreshOptions() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const _self = this;
        this.#$element.editableList('items').each(function () {
            const $vs = $(this).find('.virtual-select');
            if ($vs.length) {
                const options = createSelectOptions(_self.#entities);
                // @ts-expect-error - setOptions is not recognized
                $vs[0].setOptions(options, true);
            }
        });
    }
}

interface SelectedIds {
    [IdSelectorType.Entity]: string[];
    [IdSelectorType.Substring]: string[];
    [IdSelectorType.Regex]: string[];
}

export function getSelectedIds(elementId: string): SelectedIds {
    const items = $(elementId).editableList('items');
    // create a Set to store ids
    const selectedIds = {
        [IdSelectorType.Entity]: new Set<string>(),
        [IdSelectorType.Substring]: new Set<string>(),
        [IdSelectorType.Regex]: new Set<string>(),
    };

    items.each(function () {
        const { type } = $(this).data('data');

        let value = '';
        switch (type as EntitySelectorType) {
            case IdSelectorType.Entity: {
                const $vs = $(this).find('.virtual-select');
                // @ts-expect-error - value is not recognized
                value = $vs[0].value as string;
                break;
            }
            case IdSelectorType.Substring:
            case IdSelectorType.Regex: {
                const $input = $(this).find('.id-selector-regex');
                value = $input.val() as string;
                break;
            }
            default:
                return;
        }

        if (value.length) {
            selectedIds[type as EntitySelectorType].add(value);
        }
    });

    return {
        [IdSelectorType.Entity]: Array.from(selectedIds[IdSelectorType.Entity]),
        [IdSelectorType.Substring]: Array.from(
            selectedIds[IdSelectorType.Substring],
        ),
        [IdSelectorType.Regex]: Array.from(selectedIds[IdSelectorType.Regex]),
    };
}
