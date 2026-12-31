import { expect } from '@playwright/test';

import { openNode, test } from './helpers/editor';

const SITE =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/';

/** A fixture node of each type with a help bar, and its documentation page. */
const NODES: [id: string, page: string][] = [
    ['action-empty', 'action'],
    ['api-default', 'api'],
    ['binary-sensor-default', 'binary-sensor'],
    ['button-default', 'button'],
    ['current-state-default', 'current-state'],
    ['device-default', 'device'],
    ['events-all-default', 'events-all'],
    ['events-calendar-default', 'events-calendar'],
    ['events-state-default', 'events-state'],
    ['fire-event-default', 'fire-event'],
    ['get-entities-default', 'get-entities'],
    ['get-history-default', 'get-history'],
    ['number-default', 'number'],
    ['poll-state-default', 'poll-state'],
    ['render-template-default', 'render-template'],
    ['select-options-host', 'select'],
    ['sensor-default', 'sensor'],
    ['sentence-list', 'sentence'],
    ['switch-default', 'switch'],
    ['tag-lists', 'tag'],
    ['text-default', 'text'],
    ['time-default', 'time'],
    ['time-entity-default', 'time-entity'],
    ['trigger-state-default', 'trigger-state'],
    ['update-config-default', 'update-config'],
    ['wait-until-default', 'wait-until'],
    ['webhook-default', 'webhook'],
    ['zone-default', 'zone'],
];

for (const [id, name] of NODES) {
    test(`${name}: the tray starts with links to help`, async ({ editor }) => {
        await openNode(editor, id);
        // Node-RED's off-screen traps for password managers are not rows
        const bar = editor
            .locator('#dialog-form > :not(:has(> [id^="red-ui-trap"]))')
            .first();

        await expect(bar).toContainText('Looking for help?');
        await expect(
            bar.getByRole('link', { name: 'Documentation' }),
        ).toHaveAttribute('href', `${SITE}node/${name}.html`);
        await expect(
            bar.getByRole('link', { name: 'Github Discussions' }),
        ).toBeVisible();
        await expect(
            bar.getByRole('link', { name: 'Join Discord' }),
        ).toBeVisible();
    });
}

test.describe('in an editor that is in German', () => {
    test.use({ locale: 'de-DE' });

    test('the tray asks for help with the translation', async ({ editor }) => {
        await openNode(editor, 'api-default');

        await expect(
            editor.locator('#dialog-form ha-ws-help-bar a.translate'),
        ).toHaveAttribute(
            'href',
            'https://hosted.weblate.org/projects/node-red-contrib-home-assistant-websocket/editor/de/',
        );
    });
});
