// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { insertSocialBar } from '../../../src/editor/socialbar';

vi.mock('../../../src/editor/i18n', () => ({
    i18n: (id: string) => `t:${id}`,
}));

afterEach(() => {
    document.body.innerHTML = '';
});

describe('insertSocialBar', () => {
    it('puts the help bar at the top of the tray', () => {
        document.body.innerHTML =
            '<form id="dialog-form"><div class="form-row"></div></form>';

        insertSocialBar('api');

        const bar = document.querySelector('#dialog-form')!.firstElementChild;
        expect(bar?.localName).toBe('ha-ws-help-bar');
        expect(bar).toMatchObject({
            page: 'api',
            labels: {
                title: 't:home-assistant.ui.text.looking_for_help',
                documentation: 't:home-assistant.ui.text.documentation',
                discussions: 't:home-assistant.ui.text.discussions',
                discord: 't:home-assistant.ui.text.discord',
            },
        });
    });
});
