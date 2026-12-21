export { IdSelectorType } from '../helpers/migrate';

export enum SelectorType {
    Id = 'id',
    FriendlyName = 'friendlyName',
}

export enum PropertySelectorType {
    Floor = 'floor_registry',
    Area = 'area_registry',
    Device = 'device_registry',
    State = 'state_object',
    Label = 'label_registry',
}
