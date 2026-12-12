// @vitest-environment jsdom
import jQuery from 'jquery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Helpers from '../../../../src/nodes/entity-config/editor/helpers';

let helpers: typeof Helpers;

function setupDialog(entityType: string, friendlyName = '') {
    document.body.innerHTML = `
        <select id="node-config-input-entityType">
            <option value="${entityType}" selected>${entityType}</option>
        </select>
        <div id="ha-config-rows">
            <input id="ha-config-name" value="${friendlyName}" />
        </div>`;
}

function addObjectIdRow(value = '') {
    const $row = helpers.createRow(
        value,
        { id: 'object_id', type: 'object_id' },
        { $name: jQuery('#ha-config-name') },
    );
    jQuery('#ha-config-rows').append($row);
    return $row;
}

function objectIdInput() {
    return jQuery('#ha-config-object_id');
}

function typeObjectId(value: string) {
    objectIdInput().val(value).trigger('input');
}

function typeFriendlyName(value: string) {
    jQuery('#ha-config-name').val(value).trigger('input');
}

describe('entity ID row', () => {
    beforeEach(async () => {
        vi.resetModules();
        Object.assign(globalThis, {
            $: jQuery,
            RED: { _: (id: string) => id },
        });
        helpers =
            await import('../../../../src/nodes/entity-config/editor/helpers');
    });

    it('shows the entity type as a prefix', () => {
        setupDialog('switch');

        const $row = addObjectIdRow();

        expect($row.find('.ha-object-id-prefix').text()).toBe('switch.');
    });

    it('loads a saved entity ID', () => {
        setupDialog('switch');

        addObjectIdRow('kitchen_main');

        expect(objectIdInput().val()).toBe('kitchen_main');
        expect(objectIdInput().data('property')).toBe('object_id');
    });

    it.each(['Foo Bar', 'foo-bar', 'switch.foo'])(
        'marks %s as invalid',
        (value) => {
            setupDialog('switch');
            addObjectIdRow();

            typeObjectId(value);

            expect(objectIdInput().hasClass('input-error')).toBe(true);
        },
    );

    it.each(['foo_bar', 'light2', ''])('accepts "%s"', (value) => {
        setupDialog('switch');
        addObjectIdRow('Foo Bar');

        typeObjectId(value);

        expect(objectIdInput().hasClass('input-error')).toBe(false);
    });

    it('marks a saved invalid entity ID as soon as the row loads', () => {
        setupDialog('switch');

        addObjectIdRow('Foo Bar');

        expect(objectIdInput().hasClass('input-error')).toBe(true);
    });

    it('suggests the slugified friendly name as the placeholder', () => {
        setupDialog('switch', "Jason's Kitchen Light");

        addObjectIdRow();

        expect(objectIdInput().attr('placeholder')).toBe(
            'jasons_kitchen_light',
        );
    });

    it('updates the placeholder as the friendly name changes', () => {
        setupDialog('switch', 'Kitchen');
        addObjectIdRow();

        typeFriendlyName('Café  Lamp #2');

        expect(objectIdInput().attr('placeholder')).toBe('cafe_lamp_2');
    });

    it('shows help text', () => {
        setupDialog('switch');

        const $row = addObjectIdRow();

        expect($row.find('.form-tips').text()).toBe(
            'node-red-contrib-home-assistant-websocket/all:ha-entity-config.data.label.object_id_help',
        );
    });
});
