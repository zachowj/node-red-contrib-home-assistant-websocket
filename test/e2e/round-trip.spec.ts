import { expect } from '@playwright/test';

import { readFlowNodesByFile } from './fixtures';
import {
    expectRoundTrip,
    loadEditor,
    recordComms,
    seedCommsStores,
    test,
    watchErrors,
} from './helpers/editor';

// Every node on a flow tab in fixtures/ gets the round-trip check, so adding a
// node to the suite only takes a fixture file. Loading the editor is most of
// the cost, so each fixture file's nodes share one load. None of them changes
// the flow, and each check fails if one did.
const groups = readFlowNodesByFile().filter(({ nodes }) => nodes.length);

for (const pass of ['empty', 'seeded']) {
    test.describe(`round-trip, ${pass} comms stores`, () => {
        for (const { file, nodes } of groups) {
            test(file, async ({ page }) => {
                test.setTimeout(60_000 + nodes.length * 10_000);
                const errors = watchErrors(page);
                await recordComms(page);
                const load = async () => {
                    await loadEditor(page);
                    if (pass === 'seeded') await seedCommsStores(page);
                };
                await load();

                const failed: string[] = [];
                for (const { id, type } of nodes) {
                    const name = `${type} ${id}`;
                    errors.length = 0;
                    try {
                        await test.step(name, async () => {
                            await expectRoundTrip(page, id, type);
                            expect(errors).toEqual([]);
                        });
                    } catch (error) {
                        failed.push(`${name}: ${(error as Error).message}`);
                        // Start the next node from a clean editor
                        await load();
                    }
                }
                expect(failed, 'nodes that failed the round trip').toEqual([]);
            });
        }
    });
}
