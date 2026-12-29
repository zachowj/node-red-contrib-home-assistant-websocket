import path from 'path';

import {
    mockDeviceRoutes,
    openConfig,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

// Not a check: `pnpm tray-shot` runs this to save PNGs of edit trays, so an
// agent can look at a layout. Skipped in the suite.
const ids = (process.env.TRAY_SHOT ?? '').split(',').filter(Boolean);
const seeded = process.env.TRAY_SHOT_SEEDED === '1';
const dark = process.env.TRAY_SHOT_DARK === '1';
const open = process.env.TRAY_SHOT_OPEN;
const padding = 16;
const outDir = path.resolve(__dirname, '../../test-results/tray-shots');

test.describe('tray shot', () => {
    test.skip(!ids.length, 'run through `pnpm tray-shot <node id>`');
    // Tall enough that the whole tray is in view
    test.use({ viewport: { width: 1280, height: 2400 } });

    for (const id of ids) {
        test(id, async ({ editor }) => {
            // the editor's appearance setting follows the OS by default
            if (dark) await editor.emulateMedia({ colorScheme: 'dark' });
            if (seeded) {
                await mockDeviceRoutes(editor);
                await seedCommsStores(editor);
            }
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
            const name = [
                id,
                seeded && 'seeded',
                dark && 'dark',
                open && 'open',
            ];
            const file = path.join(
                outDir,
                `${name.filter(Boolean).join('-')}.png`,
            );
            const form = config
                ? '#node-config-dialog-edit-form'
                : '#dialog-form';
            if (open) {
                await editor.locator(open).first().click();
                // a popup can reach past the form, so take the whole page
                await editor.screenshot({ path: file });
            } else {
                // some room left and right, without changing the layout
                const box = (await editor.locator(form).boundingBox())!;
                await editor.screenshot({
                    path: file,
                    clip: {
                        ...box,
                        x: box.x - padding,
                        width: box.width + padding * 2,
                    },
                });
            }
            console.log(file);
        });
    }
});
