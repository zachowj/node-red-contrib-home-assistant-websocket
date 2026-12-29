// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    followFields,
    onFieldChange,
    showRowsWhen,
} from '../../../src/editor/node-red/fields';

const byId = <T extends HTMLElement>(id: string) =>
    document.getElementById(id) as T;

/** As Node-RED announces a change. */
const triggerChange = (id: string) => jQuery(`#${id}`).trigger('change');

/** As the browser announces a user's change. */
const userChange = (id: string) =>
    byId(id).dispatchEvent(new Event('change', { bubbles: true }));

beforeEach(() => {
    vi.stubGlobal('$', jQuery);
    document.body.innerHTML = `
        <input id="mode" value="get" />
        <input id="enabled" type="checkbox" />
        <div class="row" id="first"></div>
        <div class="row" id="second"></div>`;
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('onFieldChange', () => {
    it('hears a change that Node-RED triggers with jQuery', () => {
        const handler = vi.fn();
        onFieldChange('#mode', handler);

        triggerChange('mode');

        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler).toHaveBeenCalledWith(byId('mode'));
    });

    it('hears a native change once', () => {
        const handler = vi.fn();
        onFieldChange('#mode', handler);

        userChange('mode');

        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('takes an element', () => {
        const handler = vi.fn();
        onFieldChange(byId('mode'), handler);

        triggerChange('mode');

        expect(handler).toHaveBeenCalledWith(byId('mode'));
    });

    it('stops only its own handler', () => {
        const stopped = vi.fn();
        const kept = vi.fn();
        const stop = onFieldChange('#mode', stopped);
        onFieldChange('#mode', kept);

        stop();
        triggerChange('mode');
        userChange('mode');

        expect(stopped).not.toHaveBeenCalled();
        expect(kept).toHaveBeenCalledTimes(2);
    });

    it('waits for a change unless asked to call the handler at once', () => {
        const waiting = vi.fn();
        const immediate = vi.fn();

        onFieldChange('#mode', waiting);
        onFieldChange('#mode', immediate, { immediate: true });

        expect(waiting).not.toHaveBeenCalled();
        expect(immediate).toHaveBeenCalledTimes(1);
        expect(immediate).toHaveBeenCalledWith(byId('mode'));

        triggerChange('mode');
        expect(immediate).toHaveBeenCalledTimes(2);
    });

    it('does nothing for a field that is not on the page', () => {
        const handler = vi.fn();

        const stop = onFieldChange('#missing', handler, { immediate: true });

        expect(handler).not.toHaveBeenCalled();
        expect(stop).not.toThrow();
    });
});

describe('showRowsWhen', () => {
    const shown = () =>
        ['first', 'second'].filter((id) => byId(id).style.display !== 'none');

    it('shows every matching row while the test passes for the value', () => {
        showRowsWhen('.row', '#mode', (value) => value === 'set');
        expect(shown()).toEqual([]);

        byId<HTMLInputElement>('mode').value = 'set';
        triggerChange('mode');
        expect(shown()).toEqual(['first', 'second']);

        byId<HTMLInputElement>('mode').value = 'get';
        userChange('mode');
        expect(shown()).toEqual([]);
    });

    it('tests whether a checkbox is checked', () => {
        const test = vi.fn((checked) => checked === true);
        showRowsWhen('#first', '#enabled', test);
        expect(test).toHaveBeenLastCalledWith(false);
        expect(shown()).toEqual(['second']);

        byId<HTMLInputElement>('enabled').checked = true;
        userChange('enabled');
        expect(test).toHaveBeenLastCalledWith(true);
        expect(shown()).toEqual(['first', 'second']);
    });

    it('leaves the rows alone when the field is not on the page', () => {
        showRowsWhen('.row', '#missing', () => false);

        expect(shown()).toEqual(['first', 'second']);
    });
});

describe('followFields', () => {
    beforeEach(() => {
        document.body.innerHTML = `
            <input id="node-input-mode" value="get" />
            <input id="node-input-enabled" type="checkbox" />
            <input id="node-config-input-host" value="ha.local" />
            <div id="tree"></div>
            <div id="row"></div>`;
    });

    it('applies the rule at once, to elements found by field or id', () => {
        followFields<{ mode: string; enabled: boolean }>(
            ['mode', 'enabled'],
            ({ mode, enabled }) => ({
                row: { title: `${mode} ${enabled}` },
                mode: { placeholder: 'p' },
            }),
        );

        expect(byId('row').title).toBe('get false');
        expect(byId<HTMLInputElement>('node-input-mode').placeholder).toBe('p');
    });

    it('reads config node fields too', () => {
        followFields<{ host: string }>(['host'], ({ host }) => ({
            row: { title: host },
        }));

        expect(byId('row').title).toBe('ha.local');
    });

    it.each(['change', 'input', 'conditions-changed'])(
        'applies it again on %s',
        (event) => {
            followFields<{ mode: string }>(['mode'], ({ mode }) => ({
                row: { title: mode },
            }));

            byId<HTMLInputElement>('node-input-mode').value = 'set';
            byId('node-input-mode').dispatchEvent(new Event(event));

            expect(byId('row').title).toBe('set');
        },
    );

    it('follows an element that is not a Node-RED field', () => {
        const tree = byId<HTMLElement & { value?: string }>('tree');
        tree.value = 'a';
        followFields<{ tree: string }>(['tree'], (values) => ({
            row: { title: values.tree },
        }));

        tree.value = 'b';
        jQuery(tree).trigger('conditions-changed');

        expect(byId('row').title).toBe('b');
    });

    it("hides and shows, beating a row's own display rule", () => {
        followFields<{ mode: string }>(['mode'], ({ mode }) => ({
            row: { hidden: mode === 'get' },
        }));
        expect(byId('row').style.display).toBe('none');

        byId<HTMLInputElement>('node-input-mode').value = 'set';
        triggerChange('node-input-mode');

        expect(byId('row').style.display).toBe('');
    });

    it('ignores a control the tray does not have', () => {
        expect(() =>
            followFields(['mode'], () => ({ missing: { title: 'x' } })),
        ).not.toThrow();
    });
});
