import { type EntityType, SERVER_ADD } from '../const';

type EntityTypeSelector = 'entityConfig' | 'exposeAsEntityConfig';

// The type for the entity config being added, until its tray takes it
let savedEntityType: EntityType | undefined;

/** An entity config added from the tray's `selector` field gets `type`. */
export const saveEntityType = (
    type: EntityType,
    selector: EntityTypeSelector = 'entityConfig',
) => {
    document
        .getElementById(`node-input-btn-${selector}-add`)
        ?.addEventListener('click', () => {
            savedEntityType = type;
        });
};

/**
 * Applies the type saved by the node the config is being added from
 * @returns Whether there was one
 */
export const setEntityType = (): boolean => {
    if (!savedEntityType) return false;
    const field = document.getElementById(
        'node-config-input-entityType',
    ) as HTMLSelectElement;
    field.value = savedEntityType;
    savedEntityType = undefined;
    return true;
};

/**
 * Picks "Add new" again in the `entityConfig` row of a node saved with it.
 * Node-RED's picker, a select by now, doesn't.
 */
export const restoreAddEntityConfig = (entityConfig: string) => {
    if (entityConfig !== SERVER_ADD) return;
    const picker = document.getElementById(
        'node-input-entityConfig',
    ) as HTMLSelectElement;
    picker.value = entityConfig;
};
