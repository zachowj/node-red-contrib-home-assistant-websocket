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

/**
 * Merges every `fixtures/*.json`. Fixtures may repeat a node (the server config
 * node) as long as the copies are identical.
 */
export function readFixtures(): FixtureNode[] {
    const nodes = new Map<string, FixtureNode>();
    const files = readdirSync(FIXTURES_DIR).filter((file) =>
        file.endsWith('.json'),
    );
    for (const file of files.sort()) {
        const flow: FixtureNode[] = JSON.parse(
            readFileSync(path.join(FIXTURES_DIR, file), 'utf-8'),
        );
        for (const node of flow) {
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
