// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as haServer from '../../../src/editor/haserver';

const node = { server: 'one' } as Parameters<typeof haServer.init>[0];

function change(value: string) {
    jQuery('#server').val(value).trigger('change');
}

describe('editor server selection', () => {
    let onChange: ReturnType<typeof vi.fn<(serverId: string) => void>>;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', { _: (id: string) => id });
        document.body.innerHTML =
            '<select id="server"><option>one</option><option>two</option></select>';
        onChange = vi.fn();
        haServer.init(node, '#server', onChange);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('follows a server picked right after the editor opens', () => {
        change('two');

        expect(onChange).toHaveBeenCalledWith('two');
        expect(haServer.getSelectedServerId()).toBe('two');
    });

    it('ignores the change the editor makes while it fills the row', () => {
        change('one');

        expect(onChange).not.toHaveBeenCalled();
    });

    it('reports every change once the editor has opened', () => {
        vi.advanceTimersByTime(500);

        change('one');

        expect(onChange).toHaveBeenCalledWith('one');
    });
});

describe('editor default server', () => {
    let haServer: typeof import('../../../src/editor/haserver');

    const select = () => document.getElementById('server') as HTMLSelectElement;
    const node = (serverId = 'one') =>
        ({
            server: serverId,
            _: (id: string) => id,
        }) as unknown as Parameters<typeof haServer.init>[0];

    beforeEach(async () => {
        vi.resetModules();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', {
            _: (id: string) => id,
            nodes: {
                eachConfig: (each: (n: unknown) => boolean) => {
                    each({ id: 'x', type: 'other' });
                    each({ id: 'two', type: 'server' });
                    each({ id: 'one', type: 'server' });
                },
            },
        });
        document.body.innerHTML =
            '<select id="server"><option>one</option><option>two</option><option>_ADD_</option></select>';
        haServer = await import('../../../src/editor/haserver');
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('picks the first server for a node that has none', () => {
        haServer.init(node(''), '#server');

        expect(select().value).toBe('two');
        expect(haServer.getSelectedServerId()).toBe('two');
    });
});
