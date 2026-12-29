// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bindShowWhen } from '../../../src/editor/node-red/fields';

function tray(rows: string) {
    document.body.innerHTML = `
        <form id="dialog-form">
            <select id="node-input-mode">
                <option>a</option><option>b</option><option>c</option>
            </select>
            <input type="checkbox" id="node-input-flag" />
            ${rows}
        </form>`;
    bindShowWhen(document.querySelector('form')!);
}

const shown = (id: string) =>
    document.getElementById(id)!.style.display !== 'none';

/** As Node-RED and the lib rows announce a change. */
function pick(value: string) {
    jQuery('#node-input-mode').val(value).trigger('change');
}

function check(checked: boolean) {
    jQuery('#node-input-flag').prop('checked', checked).trigger('change');
}

describe('data-show-when', () => {
    beforeEach(() => vi.stubGlobal('$', jQuery));
    afterEach(() => vi.unstubAllGlobals());

    it('shows a row while the checkbox is ticked', () => {
        tray('<div id="row" data-show-when="node-input-flag"></div>');
        expect(shown('row')).toBe(false);

        check(true);
        expect(shown('row')).toBe(true);

        check(false);
        expect(shown('row')).toBe(false);
    });

    it('shows a `!` row while the checkbox is unticked', () => {
        tray('<div id="row" data-show-when="!node-input-flag"></div>');
        expect(shown('row')).toBe(true);

        check(true);
        expect(shown('row')).toBe(false);
    });

    it('shows a row while the field has one of the values', () => {
        tray('<div id="row" data-show-when="node-input-mode=b|c"></div>');
        expect(shown('row')).toBe(false);

        pick('b');
        expect(shown('row')).toBe(true);
        pick('c');
        expect(shown('row')).toBe(true);
        pick('a');
        expect(shown('row')).toBe(false);
    });

    it('shows a nested row only while its rule and the outer one pass', () => {
        tray(`
            <div id="outer" data-show-when="node-input-mode=b">
                <div id="inner" data-show-when="node-input-flag"></div>
            </div>`);
        const visible = () => shown('outer') && shown('inner');

        check(true);
        expect(visible()).toBe(false);
        pick('b');
        expect(visible()).toBe(true);
        check(false);
        expect(visible()).toBe(false);
    });

    it('reads the field of its own dialog when another repeats the id', () => {
        document.body.innerHTML = `
            <form><input type="checkbox" id="node-input-flag" /></form>
            <form id="top">
                <input type="checkbox" id="node-input-flag" checked />
                <div id="row" data-show-when="node-input-flag"></div>
            </form>`;

        bindShowWhen(document.getElementById('top')!);

        expect(shown('row')).toBe(true);
    });

    it('leaves a row alone when the field is not in the dialog', () => {
        tray('<div id="row" data-show-when="node-input-missing"></div>');

        expect(shown('row')).toBe(true);
    });
});
