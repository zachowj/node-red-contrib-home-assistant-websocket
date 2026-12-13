import { expect } from '@playwright/test';

import { openNode, seedCommsStores, test } from './helpers/editor';

// Without this, a seeded pass whose data never arrived would still be green
test('seeded registry data reaches an editor widget', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'current-state-default');

    await editor.locator('#node-input-entity_id').fill('front');

    await expect(editor.locator('.ui-autocomplete li')).toContainText(
        'Front door',
    );
});
