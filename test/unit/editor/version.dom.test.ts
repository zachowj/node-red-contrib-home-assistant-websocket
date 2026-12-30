// @vitest-environment jsdom
import type { HaUpgradeDialog } from '@ha-websocket/editor-components/components/HaDialog/HaUpgradeDialog';
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

describe('isCurrentVersion', () => {
    let isCurrentVersion: typeof import('../../../src/editor/version').isCurrentVersion;

    beforeAll(async () => {
        // No version settings: the server exposes none
        vi.stubGlobal('RED', {
            settings: { get: (_key: string, def: unknown) => def },
        });
        ({ isCurrentVersion } = await import('../../../src/editor/version'));
    });

    afterAll(() => {
        vi.unstubAllGlobals();
    });

    it.each([
        ['ha-sensor', 0, false],
        ['ha-sensor', 1, false],
        ['ha-sensor', 2, true],
        ['server-state-changed', 0, false],
        ['ha-button', 0, true],
    ])('a %s node at version %i is current: %s', (type, version, expected) => {
        const node = { type, version } as unknown as Parameters<
            typeof isCurrentVersion
        >[0];

        expect(isCurrentVersion(node)).toBe(expected);
    });
});

describe('upgrade button and dialog', () => {
    type Version = typeof import('../../../src/editor/version');
    type EditorNode = Parameters<Version['onNodesAdd']>[0];

    const MODULE = 'node-red-contrib-home-assistant-websocket';
    const ACTION = 'api-call-service';
    const eachNode = vi.fn((callback: (node: object) => void) =>
        nodes.filter(({ z }) => z).forEach(callback),
    );
    const notify = vi.fn();
    const reveal = vi.fn();
    let nodes: Record<string, any>[];
    let version: Version;
    let locked: Set<string>;

    const action = (id: string, z = 'flow', changes = {}) => ({
        id,
        type: ACTION,
        name: id,
        version: 8,
        z,
        _def: { category: 'home_assistant', paletteLabel: 'action' },
        ...changes,
    });
    const add = (...added: Record<string, any>[]) => {
        nodes.push(...added);
        added.forEach((node) => version.onNodesAdd(node as any as EditorNode));
    };
    const button = () =>
        document.querySelector<HTMLButtonElement>('#upgrade-ha-node')!;
    const buttonShown = () => button().style.display !== 'none';
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    const text = (key: string) => expect.stringMatching(`\\.${key}$`);

    beforeEach(async () => {
        // jsdom has the element but not its methods
        Object.assign(HTMLDialogElement.prototype, {
            showModal(this: HTMLDialogElement) {
                this.open = true;
            },
            close(this: HTMLDialogElement) {
                this.open = false;
                this.dispatchEvent(new Event('close'));
            },
        });
        nodes = [];
        locked = new Set();
        vi.stubGlobal('RED', {
            _: (key: string) => key,
            settings: { get: (_key: string, def: unknown) => def },
            notify,
            view: { reveal, redraw: vi.fn() },
            utils: { getNodeLabel: (node: any) => node.name },
            editor: { updateNodeProperties: vi.fn() },
            nodes: {
                registry: {
                    getNodeSetForType: (type: string) => ({
                        module: type === 'inject' ? 'node-red' : MODULE,
                    }),
                },
                eachNode,
                eachConfig: (callback: (node: object) => void) =>
                    nodes.filter(({ z }) => !z).forEach(callback),
                eachWorkspace: (show: (flow: object) => void) =>
                    [{ id: 'flow', label: '<b>Flow</b>' }].forEach((flow) =>
                        show(flow),
                    ),
                eachSubflow: (show: (flow: object) => void) =>
                    [{ id: 'sub', name: 'Subflow' }].forEach((flow) =>
                        show(flow),
                    ),
                convertNode: (node: Record<string, any>) => {
                    const data = { ...node };
                    delete data._def;
                    return data;
                },
                workspace: (id: string) => ({ id, locked: locked.has(id) }),
                subflow: () => null,
                dirty: vi.fn(),
            },
        });
        document.body.innerHTML =
            '<div id="red-ui-header"><ul class="red-ui-header-toolbar"><li>Deploy</li></ul></div>';
        vi.resetModules();
        version = await import('../../../src/editor/version');
        version.setupMigrations();
    });

    afterEach(() => {
        document.body.innerHTML = '';
        vi.unstubAllGlobals();
        vi.clearAllMocks();
    });

    async function openUpgrade(...added: Record<string, any>[]) {
        add(...added);
        await settle();
        button().click();
        await settle();
        return document.querySelector('ha-ws-upgrade-dialog')!;
    }

    it('shows the button first in the header while nodes are outdated', async () => {
        expect(button().closest('li')!.nextSibling!.textContent).toBe('Deploy');
        expect(buttonShown()).toBe(false);

        const old = action('old');
        add(old, action('new', 'flow', { version: 99 }));
        await settle();
        expect(buttonShown()).toBe(true);
        expect(button().textContent).toMatch(/button_label \(1\)$/);

        nodes.splice(nodes.indexOf(old), 1);
        version.onNodesRemove(old as any as EditorNode);
        await settle();
        expect(buttonShown()).toBe(false);
    });

    it('counts once after many nodes are added or removed', async () => {
        const many = Array.from({ length: 50 }, (_, i) => action(`${i}`));
        add(...many);
        await settle();
        expect(eachNode).toHaveBeenCalledOnce();
        expect(button().textContent).toContain('(50)');

        many.splice(0, 20).forEach((node) => {
            nodes.shift();
            version.onNodesRemove(node as any as EditorNode);
        });
        await settle();
        expect(eachNode).toHaveBeenCalledTimes(2);
        expect(button().textContent).toContain('(30)');
    });

    it('ignores the nodes of other packages', async () => {
        const inject = action('inject', 'flow', { type: 'inject' });
        add(inject);
        version.onNodesRemove(inject as any as EditorNode);
        await settle();
        expect(eachNode).not.toHaveBeenCalled();
    });

    it('fills the dialog with the nodes by flow', async () => {
        const config = {
            id: 'config',
            type: 'ha-entity-config',
            name: 'config',
            version: 6,
            _def: { category: 'config' },
        };
        const entity = action('entity', 'flow', {
            type: 'ha-entity',
            entityType: 'binary_sensor',
            version: 3,
            config: [],
            _def: { paletteLabel: () => 'entity' },
        });
        const exposed = action('exposed', 'sub', {
            type: 'server-state-changed',
            version: 4,
            exposeToHomeAssistant: true,
            haConfig: [],
        });
        const dialog = await openUpgrade(
            config,
            entity,
            exposed,
            action('<i>action</i>'),
        );
        expect(dialog.open).toBe(true);
        expect(dialog.groups).toMatchObject([
            {
                heading: '<b>Flow</b>',
                nodes: [
                    {
                        id: 'entity',
                        typeLabel: 'entity',
                        conversion: '→ binary sensor',
                    },
                    { label: '<i>action</i>', flowId: 'flow' },
                ],
            },
            {
                heading: 'Subflow',
                nodes: [{ conversion: text('adds_entity_config') }],
            },
            {
                heading: text('config_nodes'),
                nodes: [{ id: 'config', typeLabel: 'ha-entity-config' }],
            },
        ]);
        const root = dialog.shadowRoot!;
        expect(root.querySelector('h3')!.textContent).toBe('<b>Flow</b>');
        expect(root.querySelector('b, i')).toBeNull();
    });

    it('reveals a node once the dialog is gone', async () => {
        const dialog = await openUpgrade(action('old'));
        reveal.mockImplementation(() =>
            expect(document.querySelector('ha-ws-upgrade-dialog')).toBeNull(),
        );
        dialog.shadowRoot!.querySelector<HTMLElement>('li button')!.click();
        await settle();
        expect(reveal.mock.calls).toEqual([['old']]);
        expect(reveal.mock.results[0].type).toBe('return');
        expect(nodes[0].version).toBe(8);
    });

    const upgrade = async (dialog: HaUpgradeDialog) => {
        dialog.dispatchEvent(new CustomEvent('upgrade-nodes'));
        await settle();
        expect(dialog.isConnected).toBe(false);
        // The button follows the upgrade
        await settle();
    };

    it('upgrades the nodes', async () => {
        await upgrade(await openUpgrade(action('one'), action('two')));
        expect(nodes.map((node) => node.version)).toEqual([9, 9]);
        expect(notify.mock.calls).toEqual([[text('all_nodes_updated')]]);
        expect(buttonShown()).toBe(false);
    });

    it('lists the nodes that could not be upgraded, as text', async () => {
        await upgrade(
            await openUpgrade(
                action('good'),
                action('<b>bad</b>', 'flow', {
                    type: 'ha-entity',
                    entityType: 'climate',
                    version: 3,
                    config: [],
                }),
            ),
        );
        expect(notify).toHaveBeenCalledExactlyOnceWith(
            expect.any(HTMLElement),
            'warning',
        );
        const message = notify.mock.calls[0][0] as HTMLElement;
        expect(message.querySelector('p')!.textContent).toEqual(
            text('not_updated'),
        );
        expect(message.querySelector('li')!.textContent).toMatch(
            /^<b>bad<\/b>: ./,
        );
        expect(button().textContent).toContain('(1)');
    });

    describe('a locked flow', () => {
        beforeEach(() => {
            locked.add('flow');
        });

        it('neither counts nor shows the button for its nodes', async () => {
            add(action('held'));
            await settle();
            expect(buttonShown()).toBe(false);

            add(action('free', 'sub'));
            await settle();
            expect(button().textContent).toMatch(/button_label \(1\)$/);
        });

        it('has its nodes counted again once it is unlocked', async () => {
            add(action('held'));
            await settle();

            locked.clear();
            version.onFlowsChange();
            await settle();
            expect(buttonShown()).toBe(true);

            locked.add('flow');
            version.onFlowsChange();
            await settle();
            expect(buttonShown()).toBe(false);
        });

        it('has its nodes listed apart, and left as they are', async () => {
            const dialog = await openUpgrade(
                action('held'),
                action('free', 'sub'),
            );
            expect(dialog.groups).toMatchObject([
                { heading: 'Subflow', nodes: [{ id: 'free' }] },
            ]);
            expect(dialog.lockedGroups).toMatchObject([
                { heading: '<b>Flow</b>', nodes: [{ id: 'held' }] },
            ]);

            await upgrade(dialog);
            expect(nodes.map((node) => node.version)).toEqual([8, 9]);
            expect(notify.mock.calls).toEqual([[text('all_nodes_updated')]]);
        });

        it('has none of its nodes upgraded on opening one', async () => {
            const held = action('held');
            add(held);

            version.versionCheckOnEditPrepare(held as any);
            await settle();

            expect(held.version).toBe(8);
            expect(notify).not.toHaveBeenCalled();
        });
    });
});
