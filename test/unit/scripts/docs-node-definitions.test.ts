import { NodeType } from '@ha-websocket/migrations';
import { execFileSync } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
    generateNodeDefinitions,
    NodeDefinition,
} from '../../../scripts/docs-node-definitions';

const ROOT = join(__dirname, '../../..');
// Config nodes sit in the editor's config sidebar, not the palette
const CONFIG_NODES: string[] = [
    NodeType.Server,
    NodeType.DeviceConfig,
    NodeType.EntityConfig,
];
const PALETTE_TYPES = Object.values(NodeType).filter(
    (type) => !CONFIG_NODES.includes(type),
);

describe('generateNodeDefinitions', () => {
    let outDir: string;
    let definitions: Record<string, NodeDefinition>;

    beforeAll(() => {
        outDir = mkdtempSync(join(tmpdir(), 'node-definitions-'));
        definitions = generateNodeDefinitions({ root: ROOT, outDir });
    });
    afterAll(() => rmSync(outDir, { recursive: true, force: true }));

    it.each(PALETTE_TYPES)(
        '%s has a colour, icon, label and inputs',
        (type) => {
            const definition = definitions[type];
            expect(definition).toBeDefined();
            expect(definition.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
            expect(definition.icon).toBeTruthy();
            expect(definition.label).toBeTruthy();
            expect(typeof definition.inputs).toBe('number');
        },
    );

    it.each(PALETTE_TYPES)('%s has its icon file served', (type) => {
        expect(existsSync(join(outDir, definitions[type].icon))).toBe(true);
    });

    it('does not define config nodes', () => {
        for (const type of CONFIG_NODES) {
            expect(definitions[type]).toBeUndefined();
        }
    });

    it('reads values from the editor registration', () => {
        expect(definitions[NodeType.Action]).toEqual({
            color: '#41BDF5',
            icon: 'icons/ha-call-service.svg',
            label: 'action',
            inputs: 1,
        });
        expect(definitions[NodeType.EventsState].inputs).toBe(0);
        expect(definitions[NodeType.Device].color).toBe('#77DD77');
    });

    it('draws Font Awesome icons as white glyph SVGs', () => {
        const { icon } = definitions[NodeType.Zone];
        expect(icon).toBe('icons/fa-map-marker.svg');
        expect(readFileSync(join(outDir, icon), 'utf8')).toMatch(
            /<path[^>]* d="[^"]+"[^>]*fill="#fff"/,
        );
    });

    it('writes the definitions as JSON beside the icons', () => {
        const written = JSON.parse(
            readFileSync(join(outDir, 'node-definitions.json'), 'utf8'),
        );
        expect(written).toEqual(definitions);
    });
});

describe('docs-node-definitions CLI', () => {
    it('writes node-definitions.json and icons to the given folder', () => {
        const outDir = mkdtempSync(join(tmpdir(), 'node-definitions-cli-'));
        try {
            execFileSync(
                'pnpm',
                ['exec', 'tsx', 'scripts/docs-node-definitions.ts', outDir],
                { cwd: ROOT, stdio: 'pipe' },
            );
            expect(existsSync(join(outDir, 'node-definitions.json'))).toBe(
                true,
            );
            expect(existsSync(join(outDir, 'icons'))).toBe(true);
        } finally {
            rmSync(outDir, { recursive: true, force: true });
        }
    }, 60_000);
});
