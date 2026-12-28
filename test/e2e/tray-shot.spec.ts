import path from 'path';

import { openConfig, openNode, seedCommsStores, test } from './helpers/editor';

// Not a check: `pnpm tray-shot` runs this to save PNGs of edit trays, so an
// agent can look at a layout. Skipped in the suite.
const ids = (process.env.TRAY_SHOT ?? '').split(',').filter(Boolean);
const seeded = process.env.TRAY_SHOT_SEEDED === '1';
const outDir = path.resolve(__dirname, '../../test-results/tray-shots');

test.describe('tray shot', () => {
    test.skip(!ids.length, 'run through `pnpm tray-shot <node id>`');
    // Tall enough that the whole tray is in view
    test.use({ viewport: { width: 1280, height: 2400 } });

    for (const id of ids) {
        test(id, async ({ editor }) => {
            if (seeded) await seedCommsStores(editor);
            // a config node is on no flow tab, and opens in its own tray
            const config = await editor.evaluate(
                (id) => !(window as any).RED.nodes.node(id).z,
                id,
            );
            await (config ? openConfig : openNode)(editor, id);
            // Node-RED's own pop-ups would cover the top of the tray
            await editor.addStyleTag({
                content: '#red-ui-notifications { display: none !important; }',
            });
            const file = path.join(
                outDir,
                `${id}${seeded ? '-seeded' : ''}.png`,
            );
            const form = config
                ? '#node-config-dialog-edit-form'
                : '#dialog-form';
            await editor.locator(form).screenshot({ path: file });
            console.log(file);
        });
    }
});
