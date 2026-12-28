import { expect, Page } from '@playwright/test';

import {
    expectRoundTrip,
    loadEditor,
    test,
    watchErrors,
} from './helpers/editor';

declare const RED: any;

const PACKAGE = 'node-red-contrib-home-assistant-websocket';
/** Marks a translated string, in place of a language that has them all */
const MARK = '¤ ';

/** Serves the editor this package's strings in another language. */
async function translate(page: Page): Promise<void> {
    await page.route('**/nodes/messages?lng=*', async (route) => {
        const response = await route.fetch();
        const catalogs = await response.json();
        const mark = (value: unknown): unknown =>
            typeof value === 'string'
                ? MARK + value
                : Object.fromEntries(
                      Object.entries(value as object).map(([key, child]) => [
                          key,
                          mark(child),
                      ]),
                  );
        for (const namespace of Object.keys(catalogs)) {
            if (namespace.startsWith(`${PACKAGE}/`)) {
                catalogs[namespace] = mark(catalogs[namespace]);
            }
        }
        await route.fulfill({ response, json: catalogs });
    });
}

/** What the editor shows for a node of each type that has no name */
function shownNames(page: Page) {
    return page.evaluate((PACKAGE) => {
        const names: Record<string, string> = {};
        for (const type of RED.nodes.registry.getNodeTypes()) {
            const def = RED.nodes.getType(type);
            if (def.set?.module !== PACKAGE) continue;

            const node: any = { _def: def, type, id: 'new' };
            for (const [key, { value }] of Object.entries<any>(def.defaults)) {
                node[key] = structuredClone(value);
            }

            if (def.category !== 'config') {
                names[`${type} palette`] = RED.utils.getPaletteLabel(type, def);
            }
            // Named after the product, and after the entity type and id
            if (!['server', 'ha-entity-config'].includes(type)) {
                names[`${type} name`] = def.label.call(node);
            }

            // Two outputs: the ones conditions give a node
            node.outputs = 2;
            node.customOutputs = [{ comparatorPropertyType: 'always' }];
            const count = type === 'trigger-state' ? 3 : 2;
            for (let i = 0; i < count; i++) {
                const label =
                    typeof def.outputLabels === 'function'
                        ? def.outputLabels.call(node, i)
                        : def.outputLabels?.[i];
                if (label) names[`${type} output ${i}`] = label;
            }
        }
        return names;
    }, PACKAGE);
}

/** The header of each of the package's palette categories */
function categoryHeaders(page: Page) {
    return Promise.all(
        [
            'home_assistant',
            'home_assistant_deprecated',
            'home_assistant_entities',
        ].map((category) =>
            page
                .locator(`#red-ui-palette-header-${category} span`)
                .textContent(),
        ),
    );
}

/** Every node as it would be written to the flow file */
function exportFlows(page: Page) {
    return page.evaluate(() =>
        JSON.stringify(RED.nodes.createCompleteNodeSet()),
    );
}

test('a flow saved in one language stays clean in another', async ({
    page,
}) => {
    const errors = watchErrors(page);
    await loadEditor(page);
    const english = await shownNames(page);
    const flows = await exportFlows(page);
    const headers = [
        'home assistant',
        'home assistant deprecated',
        'home assistant entities',
    ];
    expect(await categoryHeaders(page)).toEqual(headers);

    await translate(page);
    await loadEditor(page);

    expect(await shownNames(page)).toEqual(
        Object.fromEntries(
            Object.entries(english).map(([key, text]) => [key, MARK + text]),
        ),
    );
    expect(await categoryHeaders(page)).toEqual(
        headers.map((header) => MARK + header),
    );
    expect(await exportFlows(page)).toBe(flows);
    expect(await page.evaluate(() => RED.nodes.dirty())).toBe(false);

    // the nodes whose labels are built from their settings
    for (const [id, type] of [
        ['wait-until-default', 'ha-wait-until'],
        ['trigger-state-default', 'trigger-state'],
    ]) {
        await expectRoundTrip(page, id, type);
    }
    expect(errors).toEqual([]);
});

test('labels a custom output of trigger: state in words', async ({
    editor,
}) => {
    const label = await editor.evaluate(() =>
        RED.nodes.getType('trigger-state').outputLabels.call(
            {
                customOutputs: [
                    {
                        comparatorPropertyType: 'current_state',
                        comparatorType: 'is_not',
                        comparatorValue: 'on',
                    },
                ],
            },
            2,
        ),
    );

    expect(label).toBe('current state is not on');
});
