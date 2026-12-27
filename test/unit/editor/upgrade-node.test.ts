// @vitest-environment jsdom
import { type FlowNode, upgradeFlow } from '@ha-websocket/migrations';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { upgradeEditorNode } from '../../../src/editor/upgrade-node';
import {
    isCurrentVersion,
    versionCheck,
    versionCheckOnEditPrepare,
} from '../../../src/editor/version';

interface Port {
    id: string;
    z: string;
}

interface Link {
    source: any;
    sourcePort: number;
    target: any;
}

// Enough of the editor's node store: like it, wires are links between objects,
// an imported node lands on the active tab outside any group, and groups hold
// their nodes
function fakeEditor(
    flow: FlowNode[],
    ports: Port[] = [],
    subflows: string[] = [],
    locked: string[] = [],
) {
    const nodes = new Map<string, any>();
    const groups = new Map<string, any>();
    let links: Link[] = [];
    // A node type's output count, when its config doesn't store it
    const outputs = new WeakMap<object, number>();

    for (const node of structuredClone(flow)) {
        if (node.type === 'group') groups.set(node.id, node);
        else nodes.set(node.id, node);
    }
    const end = (id: string) => nodes.get(id) ?? ports.find((p) => p.id === id);
    for (const node of nodes.values()) {
        node.wires?.forEach((targets: string[], sourcePort: number) => {
            for (const id of targets) {
                links.push({ source: node, sourcePort, target: end(id) });
            }
        });
        if (node.wires) {
            outputs.set(node, node.wires.length);
            delete node.wires;
        }
    }
    for (const group of groups.values()) {
        group.nodes = group.nodes.map((id: string) => nodes.get(id));
    }

    const wiresOf = (node: any) =>
        Array.from({ length: node.outputs ?? outputs.get(node) }, (_, port) =>
            links
                .filter((l) => l.source === node && l.sourcePort === port)
                .map((l) => l.target.id),
        );
    const convertNode = (node: any) => ({
        ...structuredClone(node),
        ...(node.x !== undefined && { wires: wiresOf(node) }),
    });

    vi.stubGlobal('RED', {
        // Translations read as their keys
        _: (key: string) => key.split(':')[1],
        notify: vi.fn(),
        events: { on: vi.fn(), off: vi.fn() },
        utils: { getNodeLabel: (node: any) => node.name ?? node.id },
        nodes: {
            convertNode,
            workspace: (id: string) =>
                subflows.includes(id)
                    ? undefined
                    : { id, locked: locked.includes(id) },
            subflow: (id: string) =>
                subflows.includes(id)
                    ? { id, locked: locked.includes(id) }
                    : undefined,
            dirty: vi.fn(),
            registry: {
                getNodeSetForType: () => ({
                    module: 'node-red-contrib-home-assistant-websocket',
                }),
            },
            node: (id: string) => nodes.get(id) ?? null,
            group: (id: string) => groups.get(id) ?? null,
            eachNode: (callback: (node: any) => void) =>
                [...nodes.values()].filter((n) => 'x' in n).forEach(callback),
            getNodeLinks: (id: string, portType?: number) =>
                links.filter(
                    (l) => (portType === 1 ? l.target : l.source).id === id,
                ),
            addLink: (link: Link) => links.push(link),
            remove: (id: string) => {
                nodes.delete(id);
                links = links.filter(
                    (l) => l.source.id !== id && l.target.id !== id,
                );
            },
            import: (imported: FlowNode[]) => {
                for (const data of structuredClone(imported)) {
                    if (nodes.has(data.id)) throw new Error('import_conflict');
                    if (data.type === 'server-state-changed') {
                        data.wires = [[], []];
                    }
                    delete data.g;
                    outputs.set(data, data.outputs ?? data.wires?.length);
                    delete data.wires;
                    if ('x' in data) data.z = 'activeTab';
                    nodes.set(data.id, data);
                }
            },
            moveNodeToTab: (node: any, z: string) => {
                node.z = z;
            },
        },
        group: {
            addToGroup: (group: any, node: any) => {
                node.g = group.id;
                group.nodes.push(node);
            },
            removeFromGroup: (group: any, node: any) => {
                delete node.g;
                group.nodes.splice(group.nodes.indexOf(node), 1);
            },
        },
        editor: { updateNodeProperties: vi.fn() },
        view: {
            redraw: vi.fn(),
            selection: () => ({ nodes: [nodes.get('e1')] }),
        },
        tray: { close: vi.fn() },
    });

    return {
        node: (id: string) => nodes.get(id),
        links: () => links.map((l) => [l.source.id, l.sourcePort, l.target.id]),
        flow: () => [
            ...[...nodes.values()].map(convertNode),
            ...[...groups.values()].map((g) => ({
                ...g,
                nodes: g.nodes.map((n: any) => n.id),
            })),
        ],
    };
}

const byId = (flow: FlowNode[]) =>
    Object.fromEntries(
        flow.map((node) => [
            node.id,
            // The editor's own bookkeeping
            { ...node, changed: undefined, dirty: undefined },
        ]),
    );

const haEntity = (rest: Record<string, unknown> = {}): FlowNode => ({
    id: 'e1',
    type: 'ha-entity',
    version: 3,
    z: 'tab1',
    name: 'Temp',
    server: 's1',
    entityType: 'sensor',
    config: [{ property: 'name', value: 'Temperature' }],
    state: 'payload',
    stateType: 'msg',
    attributes: [],
    resend: true,
    outputLocation: 'payload',
    outputLocationType: 'msg',
    x: 10,
    y: 20,
    wires: [['d1']],
    ...rest,
});

const debug = (id: string, rest: Record<string, unknown> = {}) => ({
    id,
    type: 'debug',
    z: 'tab1',
    x: 1,
    y: 1,
    ...rest,
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('upgradeEditorNode', () => {
    it.each([
        ['an `ha-entity` sensor', haEntity()],
        [
            'an `ha-entity` switch',
            haEntity({ entityType: 'switch', wires: [['d1'], []] }),
        ],
        [
            'an exposed event node',
            {
                id: 'e1',
                type: 'server-state-changed',
                version: 4,
                z: 'tab1',
                name: 'Door',
                server: 's1',
                exposeToHomeAssistant: true,
                haConfig: [],
                x: 10,
                y: 20,
                wires: [['d1'], []],
            },
        ],
    ])('should leave %s as a flow upgrade does', (_, node) => {
        const input = [
            { ...node, g: 'g1', d: true, info: 'About' },
            debug('i1', { wires: [['e1']] }),
            debug('d1', { wires: [] }),
            debug('st1', { type: 'status', scope: ['e1', 'i1'], wires: [[]] }),
            debug('ca1', { type: 'catch', scope: null, wires: [[]] }),
            { id: 'g1', type: 'group', z: 'tab1', nodes: ['i1', 'e1'] },
        ];
        const editor = fakeEditor(input);
        const upgraded = upgradeFlow(input);
        if ('error' in upgraded) throw new Error(upgraded.error);

        upgradeEditorNode(editor.node('e1'));

        const actual = byId(editor.flow());
        const expected = byId(upgraded.flow);
        // Only the order of the group's members may differ
        expected.g1.nodes = expect.arrayContaining(expected.g1.nodes);
        expect(actual).toEqual(expected);
    });

    it('should return the converted node, marked as changed', () => {
        const editor = fakeEditor([haEntity(), debug('d1')]);

        const result = upgradeEditorNode(editor.node('e1'));

        expect(result).toEqual({ node: expect.anything() });
        expect(result.node.type).toBe('ha-sensor');
        expect(result.node).toBe(editor.node(result.node.id));
        expect(result.node.changed).toBe(true);
    });

    // `ha-entity` is retired
    it('should count an `ha-entity` at its latest version as outdated', () => {
        const editor = fakeEditor([haEntity(), debug('d1')]);

        expect(isCurrentVersion(editor.node('e1'))).toBe(false);
    });

    // Opening a selected node checks its version twice, the second time with the
    // node that the first check replaced
    it('should leave the replaced node with nothing to upgrade', () => {
        const editor = fakeEditor([haEntity(), debug('d1')]);
        const oldNode = editor.node('e1');

        upgradeEditorNode(oldNode);

        expect(isCurrentVersion(oldNode)).toBe(true);
    });

    it('should close a tray that opens on the replaced node', () => {
        const editor = fakeEditor([haEntity(), debug('d1')]);
        const oldNode = editor.node('e1');
        upgradeEditorNode(oldNode);
        const flow = editor.flow();

        versionCheckOnEditPrepare(oldNode);

        expect(RED.tray.close).toHaveBeenCalledOnce();
        expect(editor.flow()).toStrictEqual(flow);
    });

    it('should leave a replaced event node on the schema its dialog reads', () => {
        const editor = fakeEditor([
            {
                id: 'e1',
                type: 'server-state-changed',
                version: 4,
                entityidfilter: 'sun.sun',
                entityidfiltertype: 'exact',
                exposeToHomeAssistant: true,
                haConfig: [],
                x: 1,
                y: 1,
                wires: [[], []],
            },
        ]);
        const oldNode = editor.node('e1');

        upgradeEditorNode(oldNode);

        expect(oldNode).toMatchObject({
            id: 'e1',
            version: 7,
            entities: { entity: ['sun.sun'] },
        });
        expect(isCurrentVersion(oldNode)).toBe(true);
    });

    it('should keep the wires to and from a subflow’s ports', () => {
        const ports = [
            { id: 'in', z: 'sf1' },
            { id: 'out', z: 'sf1' },
        ];
        const editor = fakeEditor(
            [haEntity({ z: 'sf1', wires: [['out', 'e1']] })],
            ports,
        );
        RED.nodes.addLink({
            source: ports[0],
            sourcePort: 0,
            target: editor.node('e1'),
        } as any);

        const { id } = upgradeEditorNode(editor.node('e1')).node;

        expect(editor.links()).toEqual(
            expect.arrayContaining([
                ['in', 0, id],
                [id, 0, 'out'],
                [id, 0, id],
            ]),
        );
        expect(editor.links()).toHaveLength(3);
    });

    it('should not give the new node an id that the editor already uses', () => {
        const first = fakeEditor([haEntity(), debug('d1')]);
        const { id } = upgradeEditorNode(first.node('e1')).node;
        const editor = fakeEditor([haEntity(), debug('d1'), debug(id)]);

        const result = upgradeEditorNode(editor.node('e1'));

        expect(result.node.id).not.toBe(id);
    });

    it('should migrate a node in place and drop what migrations removed', () => {
        const editor = fakeEditor([
            {
                id: 'a1',
                type: 'ha-time-entity',
                version: 0,
                x: 1,
                y: 1,
                wires: [['d1']],
            },
            debug('d1'),
        ]);
        const node = editor.node('a1');

        const result = upgradeEditorNode(node);

        expect(result).toEqual({ node });
        expect(node).toMatchObject({ version: 1, availableType: 'bool' });
        expect(node.changed).toBe(true);
        expect(editor.links()).toEqual([['a1', 0, 'd1']]);
        expect(RED.editor.updateNodeProperties).toHaveBeenCalledWith(node);
    });

    it.each([
        [
            'from a newer release',
            haEntity({ version: 99 }),
            'home-assistant.ui.migrations.newer_release',
        ],
        [
            'whose upgrade fails',
            haEntity({ entityType: 'climate' }),
            'Unsupported entity type: climate',
        ],
    ])('should leave a node %s unchanged', (_, node, warning) => {
        const input = [node, debug('d1', { wires: [] })];
        const editor = fakeEditor(input);
        const before = editor.flow();

        const result = upgradeEditorNode(editor.node('e1'));

        expect(result).toEqual({ node: editor.node('e1'), warning });
        expect(editor.flow()).toStrictEqual(before);
    });
});

describe('a node on a locked flow', () => {
    const timeEntity = (rest: Record<string, unknown> = {}): FlowNode => ({
        id: 'a1',
        type: 'ha-time-entity',
        version: 0,
        z: 'tab1',
        x: 1,
        y: 1,
        wires: [[]],
        ...rest,
    });

    it.each([
        ['a flow', haEntity(), []],
        ['a subflow', haEntity(), ['tab1']],
        ['a flow, migrated in place', timeEntity({ id: 'e1' }), []],
    ])('should be left unchanged on %s', (_, node, subflows) => {
        const editor = fakeEditor(
            [node, debug('d1', { wires: [] })],
            [],
            subflows,
            ['tab1'],
        );
        const before = editor.flow();

        const result = upgradeEditorNode(editor.node('e1'));

        expect(result).toEqual({
            node: editor.node('e1'),
            warning: 'home-assistant.ui.migrations.locked_flow',
        });
        expect(editor.flow()).toStrictEqual(before);
    });

    it('should be upgraded once its flow is unlocked', () => {
        const locked = ['tab1'];
        const editor = fakeEditor([timeEntity()], [], [], locked);
        upgradeEditorNode(editor.node('a1'));

        locked.pop();
        const result = upgradeEditorNode(editor.node('a1'));

        expect(result).toEqual({ node: editor.node('a1') });
        expect(editor.node('a1').version).toBe(1);
    });
});

describe('a node converted inside a subflow', () => {
    const sharedEntityWarnings = () =>
        vi
            .mocked(RED.notify)
            .mock.calls.filter(([, type]) => type === 'warning')
            .map(([message]) => (message as unknown as HTMLElement).textContent)
            .filter((text) => text?.includes('migrations.shared_entity'));

    it.each([
        ['selected', () => versionCheck()],
        ['opened', (node: any) => versionCheckOnEditPrepare(node)],
    ])('should warn about its new entity when %s', (_, check) => {
        // Leaves the update button's deferred refresh unrun: it needs a page
        vi.useFakeTimers();
        const editor = fakeEditor(
            [haEntity({ z: 'sf1', name: '<b>Temp</b>', wires: [[]] })],
            [],
            ['sf1'],
        );

        check(editor.node('e1'));

        expect(sharedEntityWarnings()).toEqual([
            'home-assistant.ui.migrations.shared_entity<b>Temp</b>',
        ]);
    });

    it('should not warn about a node on a flow tab', () => {
        vi.useFakeTimers();
        fakeEditor([haEntity({ wires: [[]] })]);

        versionCheck();

        expect(sharedEntityWarnings()).toEqual([]);
    });
});
