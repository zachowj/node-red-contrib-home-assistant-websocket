import { SelectorType } from '../../../common/const';
import { SlimHassEntity } from '../../../types/home-assistant';
import { VirtualSelectOption } from '../../../types/virtual-select';
import { getUiSettings } from '../../haserver';

export function createSelectOptions(
    entities: SlimHassEntity[],
): VirtualSelectOption[] {
    const useEntityId = getUiSettings().entitySelector === SelectorType.Id;
    const list: VirtualSelectOption[] = entities.map((entity) => {
        const label = useEntityId
            ? entity.entity_id
            : entity.attributes?.friendly_name || entity.entity_id;
        const description = useEntityId
            ? entity.attributes?.friendly_name
            : entity.entity_id;
        return {
            label,
            value: entity.entity_id,
            description,
        };
    });

    return list.sort((a, b) =>
        (a.label ?? a.value).localeCompare(b.label ?? b.value),
    );
}

export function createVirtualSelect(
    entities: SlimHassEntity[],
    value: string,
): any {
    const $div = $('<div>', {
        class: 'virtual-select',
        style: 'flex:1;',
    });

    // @ts-expect-error - VirtualSelect is not recognized
    VirtualSelect.init({
        ele: $div[0],
        hideClearButton: true,
        search: true,
        maxWidth: '100%',
        options: createSelectOptions(entities),
        placeholder: '',
        allowNewOption: true,
        optionsCount: 6,
        selectedValue: value,
        hasOptionDescription: true,
    });

    return $div;
}
