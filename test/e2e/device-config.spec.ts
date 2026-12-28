import { expect } from '@playwright/test';

import {
    expectConfigRoundTrip,
    exportNode,
    openConfig,
    seedCommsStores,
    test,
} from './helpers/editor';

// Config nodes aren't on a flow tab, so round-trip.spec.ts doesn't open them
const configId = 'device-config-round-trip';

for (const pass of ['empty', 'seeded']) {
    test(`device-config round-trip, ${pass} comms stores`, async ({
        editor,
    }) => {
        if (pass === 'seeded') await seedCommsStores(editor);
        await expectConfigRoundTrip(editor, configId, 'ha-device-config');
    });
}

test('device-config saves what is typed in its rows', async ({ editor }) => {
    await openConfig(editor, configId);
    const values = {
        name: 'Shed',
        manufacturer: 'Acme',
        model: 'Mk 2',
        swVersion: '4.5',
        hwVersion: '6',
    };
    for (const [key, value] of Object.entries(values)) {
        await editor.locator(`#node-config-input-${key} input`).fill(value);
    }
    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);

    expect(await exportNode(editor, configId)).toMatchObject(values);
});
