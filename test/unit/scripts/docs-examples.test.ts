import { getCurrentVersion } from '@ha-websocket/migrations';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { migrateExamples } from '../../../scripts/docs-examples';

const LATEST_ACTION = getCurrentVersion('api-call-service' as any);
const STALE_ACTION = {
    id: 'a1',
    type: 'api-call-service',
    z: 'tab',
    name: 'stale',
    version: 1,
    server: 'srv',
    service_domain: 'light',
    service: 'turn_on',
    wires: [[]],
};
const CORE_NODE = {
    z: 'tab',
    id: 'c1',
    type: 'inject',
    name: 'x',
    wires: [[]],
};
const OTHER_NODE = { id: 'o1', type: 'eztimer', version: 0, wires: [[]] };

let root: string;

function write(rel: string, content: unknown, compact = false): string {
    const path = join(root, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(
        path,
        typeof content === 'string'
            ? content
            : compact
              ? JSON.stringify(content)
              : JSON.stringify(content, null, 4) + '\n',
    );
    return path;
}
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'docs-examples-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('migrateExamples', () => {
    it('migrates stale HA nodes to the latest version and writes 4-space JSON with a trailing newline', () => {
        write('examples/a.json', [STALE_ACTION], true);

        const result = migrateExamples({ root });

        const out = read('examples/a.json');
        expect(out.endsWith('}\n]\n')).toBe(true);
        expect(out).toContain('\n    {\n        "id": "a1"');
        expect(JSON.parse(out)[0].version).toBe(LATEST_ACTION);
        expect(LATEST_ACTION).toBeGreaterThan(1);
        expect(result.changed).toEqual(['a.json']);
    });

    it('keeps key order, appending new keys', () => {
        write('examples/a.json', [STALE_ACTION]);
        migrateExamples({ root });
        const keys = Object.keys(JSON.parse(read('examples/a.json'))[0]);
        const original = Object.keys(STALE_ACTION);
        const kept = keys.filter((k) => original.includes(k));
        const added = keys.filter((k) => !original.includes(k));
        expect(kept).toEqual(original.filter((k) => keys.includes(k)));
        expect(added.length).toBeGreaterThan(0);
        expect(keys.slice(kept.length)).toEqual(added);
    });

    it('does not rewrite up-to-date files', () => {
        const odd = `[{"id":"a1","type":"api-call-service","version":${LATEST_ACTION}}]`;
        write('examples/a.json', odd);
        const result = migrateExamples({ root });
        expect(read('examples/a.json')).toBe(odd);
        expect(result.changed).toEqual([]);
    });

    it('leaves core and other-package nodes byte-for-byte unchanged', () => {
        const raw = JSON.stringify([CORE_NODE, OTHER_NODE]);
        write('examples/a.json', raw);
        const result = migrateExamples({ root });
        expect(read('examples/a.json')).toBe(raw);
        expect(result.changed).toEqual([]);
    });

    it('keeps core nodes untouched inside a file that changes', () => {
        write('examples/a.json', [CORE_NODE, STALE_ACTION, OTHER_NODE]);
        migrateExamples({ root });
        const nodes = JSON.parse(read('examples/a.json'));
        expect(nodes[0]).toEqual(CORE_NODE);
        expect(nodes[2]).toEqual(OTHER_NODE);
    });

    it('handles a single node object', () => {
        write('examples/single.json', STALE_ACTION);
        const result = migrateExamples({ root });
        const parsed = JSON.parse(read('examples/single.json'));
        expect(Array.isArray(parsed)).toBe(false);
        expect(parsed.version).toBe(LATEST_ACTION);
        expect(result.changed).toEqual(['single.json']);
    });

    it('skips historical examples', () => {
        const raw = JSON.stringify([STALE_ACTION]);
        write('examples/old/subflow_1_0_0.json', raw);
        const result = migrateExamples({
            root,
            historical: ['old/subflow_1_0_0.json'],
        });
        expect(read('examples/old/subflow_1_0_0.json')).toBe(raw);
        expect(result.changed).toEqual([]);
        expect(result.stale).toEqual([]);
    });

    it('ships the agreed historical list as the default', async () => {
        const { HISTORICAL_EXAMPLES } =
            await import('../../../scripts/docs-examples');
        const dir = 'cookbook/actionable-notifications-subflow-for-android/';
        expect(HISTORICAL_EXAMPLES).toEqual([
            `${dir}subflow_1_1_0.json`,
            `${dir}subflow_1_0_1.json`,
            `${dir}subflow_1_0_0.json`,
            `${dir}subflow.json`,
            'cookbook/holiday-lights-scheduler-and-demo-mode-for-wled/holiday-lights-scheduler-and-demo-mode-for-wled_v0.json',
        ]);
    });

    it('groups changed flows by the docs page that references them', () => {
        write('examples/cookbook/a.json', [STALE_ACTION]);
        write('examples/cookbook/b.json', [STALE_ACTION]);
        write('examples/cookbook/c.json', [STALE_ACTION]);
        write(
            'docs/cookbook/page-one.md',
            '# One\n\n@[code](@examples/cookbook/a.json)\n',
        );
        write(
            'docs/cookbook/page-two.md',
            '# Two\n\n<ExampleFlow path="cookbook/b.json" />\n\n@[code](@examples/cookbook/a.json)\n',
        );
        const result = migrateExamples({ root });
        expect(result.report).toEqual({
            'docs/cookbook/page-one.md': ['cookbook/a.json'],
            'docs/cookbook/page-two.md': ['cookbook/a.json', 'cookbook/b.json'],
            '(no docs page)': ['cookbook/c.json'],
        });
    });

    it('warns about ha-entity without failing or changing it', () => {
        const raw = JSON.stringify([
            { id: 'e1', type: 'ha-entity', version: 0 },
        ]);
        write('examples/e.json', raw);
        const result = migrateExamples({ root, check: true });
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain('e.json');
        expect(result.stale).toEqual([]);
        expect(result.exitCode).toBe(0);
    });

    describe('check mode', () => {
        it('writes nothing and fails naming each stale file and node', () => {
            const raw = JSON.stringify([STALE_ACTION]);
            write('examples/a.json', raw);
            const result = migrateExamples({ root, check: true });
            expect(read('examples/a.json')).toBe(raw);
            expect(result.exitCode).toBe(1);
            expect(result.stale).toEqual([
                { file: 'a.json', node: 'a1', type: 'api-call-service' },
            ]);
        });

        it('passes when everything is current', () => {
            write('examples/a.json', [CORE_NODE]);
            expect(migrateExamples({ root, check: true }).exitCode).toBe(0);
        });

        it('ignores stale historical examples', () => {
            write('examples/h.json', [STALE_ACTION]);
            const result = migrateExamples({
                root,
                check: true,
                historical: ['h.json'],
            });
            expect(result.exitCode).toBe(0);
        });
    });
});
