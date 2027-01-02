// The upgrade notices of the deployed nodes: those a migration saved on a node,
// until dismissed, and the old message inputs a node has received. The
// IssueService sends them to the editor.
import { Node } from 'node-red';

import { RED } from '../../../globals';
import storageService from '../StorageService';

export type InputNotice =
    | 'input-action-domain-service'
    | 'input-action-entity-id-target'
    | 'input-get-entities-rules'
    | 'input-wait-until-entity'
    | 'input-wait-until-comparison';

class UpgradeNotices {
    // Saved on the deployed nodes, dismissed ones included
    #config = new Map<string, string[]>();
    #listeners: (() => void)[] = [];

    onChange(listener: () => void) {
        this.#listeners.push(listener);
    }

    #changed() {
        this.#listeners.forEach((listener) => listener());
    }

    /** Sets the notices saved on a node. Returns whether that changed them. */
    setNode(nodeId: string, notices: string[]): boolean {
        const previous = this.#config.get(nodeId) ?? [];
        if (notices.length) this.#config.set(nodeId, notices);
        else this.#config.delete(nodeId);

        return previous.join() !== notices.join();
    }

    /**
     * Forgets the nodes' saved notices, but not what is stored. Returns whether
     * there were any.
     */
    clear(): boolean {
        const had = this.#config.size > 0;
        this.#config.clear();
        return had;
    }

    /** What to show for each node that has something. */
    list(): Map<string, string[]> {
        const { dismissed, inputs } = storageService.getNotices();
        const list = new Map<string, string[]>();
        for (const [nodeId, notices] of this.#config) {
            const shown = notices.filter(
                (notice) => !dismissed[nodeId]?.includes(notice),
            );
            if (shown.length) list.set(nodeId, shown);
        }
        for (const [nodeId, notices] of Object.entries(inputs)) {
            list.set(nodeId, [...(list.get(nodeId) ?? []), ...notices]);
        }

        return list;
    }

    /** Saves that a node received an old input, until it is dismissed. */
    async recordInput(node: Node, notice: InputNotice): Promise<void> {
        // The editor knows a node in a subflow by its template's id
        const nodeId = (node as Node & { _alias?: string })._alias ?? node.id;
        if (storageService.getNotices().inputs[nodeId]?.includes(notice)) {
            return;
        }
        try {
            await storageService.updateNotices(({ inputs }) => {
                const notices = inputs[nodeId] ?? [];
                if (!notices.includes(notice)) {
                    inputs[nodeId] = [...notices, notice];
                }
            });
            this.#changed();
        } catch (error) {
            RED.log.error(error as Error);
        }
    }

    /**
     * Removes one notice. A saved one stays dismissed, an old input comes back
     * when it arrives again.
     * `nodeIds` are the ids the node has, or will have once upgraded.
     */
    async dismiss(nodeIds: string[], notice: string): Promise<void> {
        await storageService.updateNotices(({ dismissed, inputs }) => {
            for (const nodeId of nodeIds) {
                if (inputs[nodeId]?.includes(notice)) {
                    inputs[nodeId] = inputs[nodeId].filter((n) => n !== notice);
                    if (!inputs[nodeId].length) delete inputs[nodeId];
                } else if (!dismissed[nodeId]?.includes(notice)) {
                    dismissed[nodeId] = [...(dismissed[nodeId] ?? []), notice];
                }
            }
        });
        this.#changed();
    }

    /**
     * Forgets the old inputs of deleted nodes. Dismissals are kept, so that a
     * flow that comes back doesn't bring them back.
     */
    async prune(exists: (nodeId: string) => boolean): Promise<void> {
        const gone = Object.keys(storageService.getNotices().inputs).filter(
            (nodeId) => !exists(nodeId),
        );
        if (!gone.length) return;

        await storageService.updateNotices(({ inputs }) => {
            gone.forEach((nodeId) => delete inputs[nodeId]);
        });
        this.#changed();
    }
}

export default new UpgradeNotices();
