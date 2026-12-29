// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EntityType } from '../../../src/const';
import {
    restoreAddEntityConfig,
    saveEntityType,
    setEntityType,
} from '../../../src/editor/entityType';

const field = () =>
    document.getElementById('node-config-input-entityType') as HTMLInputElement;

describe('the entity type of a new entity config', () => {
    beforeEach(() => {
        vi.stubGlobal('$', jQuery);
        document.body.innerHTML =
            '<a id="node-input-btn-entityConfig-add"></a>' +
            '<a id="node-input-btn-exposeAsEntityConfig-add"></a>' +
            '<input id="node-config-input-entityType" />';
    });

    afterEach(() => {
        setEntityType();
        vi.unstubAllGlobals();
    });

    const add = (selector: string) =>
        document.getElementById(`node-input-btn-${selector}-add`)!.click();

    it('is the type of the row the config is added from', () => {
        saveEntityType(EntityType.Number);
        saveEntityType(EntityType.Switch, 'exposeAsEntityConfig');

        add('exposeAsEntityConfig');

        expect(setEntityType()).toBe(true);
        expect(field().value).toBe('switch');
    });

    it('is taken once', () => {
        saveEntityType(EntityType.Number);
        add('entityConfig');
        setEntityType();
        field().value = 'kept';

        expect(setEntityType()).toBe(false);
        expect(field().value).toBe('kept');
    });

    it('is not left on the page', () => {
        saveEntityType(EntityType.Number);
        add('entityConfig');

        expect(jQuery('body').data('haEntityType')).toBeUndefined();
    });
});

describe('a node saved with "Add new" in its entity config row', () => {
    const picked = (stored: string) => {
        document.body.innerHTML = `
            <select id="node-input-entityConfig">
                <option value="abc" selected></option>
                <option value="_ADD_"></option>
            </select>`;
        restoreAddEntityConfig(stored);
        return document.querySelector('select')!.value;
    };

    it('has it picked again', () => {
        expect(picked('_ADD_')).toBe('_ADD_');
    });

    it('leaves the picker alone otherwise', () => {
        expect(picked('abc')).toBe('abc');
    });
});
