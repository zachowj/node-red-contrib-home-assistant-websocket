import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { isDeepStrictEqual } from 'util';

const FIXTURES_DIR = path.join(__dirname, 'fixtures');

export interface FixtureNode {
    id: string;
    type: string;
    /** The flow tab; absent on tabs and config nodes */
    z?: string;
    [key: string]: unknown;
}

function fixtureFiles(): string[] {
    return readdirSync(FIXTURES_DIR)
        .filter((file) => file.endsWith('.json'))
        .sort();
}

function readFixtureFile(file: string): FixtureNode[] {
    return JSON.parse(readFileSync(path.join(FIXTURES_DIR, file), 'utf-8'));
}

/**
 * The flow-tab nodes of each fixture file, each node under the first file
 * that has it.
 */
export function readFlowNodesByFile(): {
    file: string;
    nodes: FixtureNode[];
}[] {
    const seen = new Set<string>();
    return fixtureFiles().map((file) => ({
        file,
        nodes: readFixtureFile(file).filter((node) => {
            if (!node.z || seen.has(node.id)) return false;
            seen.add(node.id);
            return true;
        }),
    }));
}

/**
 * Merges every `fixtures/*.json`. Fixtures may repeat a node (the server config
 * node) as long as the copies are identical.
 */
export function readFixtures(): FixtureNode[] {
    const nodes = new Map<string, FixtureNode>();
    for (const file of fixtureFiles()) {
        for (const node of readFixtureFile(file)) {
            const existing = nodes.get(node.id);
            if (existing && !isDeepStrictEqual(existing, node)) {
                throw new Error(
                    `${file}: node id "${node.id}" is already used by a different node`,
                );
            }
            nodes.set(node.id, node);
        }
    }
    return Array.from(nodes.values());
}
