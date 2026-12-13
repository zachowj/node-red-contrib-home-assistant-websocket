import { expect } from '@playwright/test';

import { openNode, seedCommsStores, test } from './helpers/editor';

// Without this, a seeded pass whose data never arrived would still be green
test('seeded registry data reaches an editor widget', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'current-state-default');

    const entity = editor.locator('#node-input-entity_id');
    await entity.locator('.field').click();
    await entity.locator('.search input').fill('front');

    await expect(
        entity.getByRole('option', { name: /Front door/ }),
    ).toBeVisible();
});
