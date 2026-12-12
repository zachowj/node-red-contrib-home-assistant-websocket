import { readdirSync, readFileSync } from 'fs';
import path from 'path';

import { expectRoundTrip, seedCommsStores, test } from './helpers/editor';

// Every node on a flow tab in fixtures/ gets the round-trip check, so adding a
// node to the suite only takes a fixture file.
const fixturesDir = path.join(__dirname, 'fixtures');
const nodes = readdirSync(fixturesDir)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) =>
        JSON.parse(readFileSync(path.join(fixturesDir, file), 'utf-8')),
    )
    .filter((node) => node.z);

for (const pass of ['empty', 'seeded']) {
    test.describe(`round-trip, ${pass} comms stores`, () => {
        for (const { id, type } of nodes) {
            test(`${type} ${id}`, async ({ editor }) => {
                if (pass === 'seeded') await seedCommsStores(editor);
                await expectRoundTrip(editor, id);
            });
        }
    });
}
