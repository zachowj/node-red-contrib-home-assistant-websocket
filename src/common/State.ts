import { isDeepStrictEqual } from 'util';

import { BaseNode, NodeDone } from '../types/nodes';
import { NodeEvent } from './events/Events';
import storageService, {
    LastPayloadData,
    RuntimeConfig,
} from './services/StorageService';

export default class State {
    #enabled = false;
    #lastPayload?: LastPayloadData;
    #runtimeConfig?: RuntimeConfig;
    readonly #restoreRuntimeConfig?: (stored: RuntimeConfig) => RuntimeConfig;
    #node: BaseNode;
    #closed = false;
    #loaded = false;
    readonly ready: Promise<void>;

    /**
     * @param options.restoreRuntimeConfig - Store the runtime config, and pick
     * what to keep of it when it's restored. Without this it's only in memory,
     * and any stored one is deleted.
     */
    constructor(
        node: BaseNode,
        {
            restoreRuntimeConfig,
        }: {
            restoreRuntimeConfig?: (stored: RuntimeConfig) => RuntimeConfig;
        } = {},
    ) {
        this.#node = node;
        this.#restoreRuntimeConfig = restoreRuntimeConfig;
        if (storageService.isReady()) {
            this.#restore();
            this.ready = Promise.resolve();
        } else {
            this.ready = storageService.attach(node).then(() => {
                this.#restore();
                if (!this.#closed) this.#emitChange();
            });
        }
        this.ready.catch((error) => node.error(error));

        node.on(NodeEvent.Close, this.#onClose.bind(this));
    }

    async #onClose(removed: boolean, done: NodeDone) {
        this.#closed = true;
        try {
            if (removed) await storageService.removeNodeData(this.#node.id);
            done();
        } catch (error) {
            done(error as Error);
        }
    }

    isEnabled(): boolean {
        this.#restore();
        return this.#enabled;
    }

    isClosed(): boolean {
        return this.#closed;
    }

    async setEnabled(state: boolean) {
        if (!this.#loaded) await this.ready;
        this.#enabled = state;
        // Before the save, so that the node reacts the moment it's switched
        this.#emitChange();
        await storageService
            .saveNodeData(this.#node.id, 'isEnabled', state)
            .catch(this.#node.error);
    }

    async setLastPayload(payload: LastPayloadData) {
        if (!this.#loaded) await this.ready;
        this.#lastPayload = payload;
        await storageService
            .saveNodeData(this.#node.id, 'lastPayload', payload)
            .catch(this.#node.error);
        this.#emitChange();
    }

    getLastPayload(): LastPayloadData | undefined {
        this.#restore();
        return this.#lastPayload;
    }

    async setRuntimeConfig(config?: RuntimeConfig) {
        if (!this.#loaded) await this.ready;
        this.#runtimeConfig = config;
        if (this.#restoreRuntimeConfig) {
            await this.#saveRuntimeConfig(config);
        }
    }

    getRuntimeConfig(): RuntimeConfig | undefined {
        this.#restore();
        return this.#runtimeConfig;
    }

    #saveRuntimeConfig(config?: RuntimeConfig): Promise<void> {
        return storageService
            .saveNodeData(this.#node.id, 'runtimeConfig', config)
            .catch((error) => this.#node.error(error));
    }

    #restore(): void {
        if (this.#loaded || !storageService.isReady()) return;
        this.#enabled =
            storageService.getNodeData(this.#node.id, 'isEnabled') ?? true;
        this.#lastPayload = storageService.getNodeData(
            this.#node.id,
            'lastPayload',
        );
        const stored = storageService.getNodeData(
            this.#node.id,
            'runtimeConfig',
        );
        if (stored) {
            this.#runtimeConfig = this.#restoreRuntimeConfig?.(stored);
            if (!isDeepStrictEqual(this.#runtimeConfig, stored)) {
                this.#saveRuntimeConfig(this.#runtimeConfig);
            }
        }
        this.#loaded = true;
    }

    #emitChange(): void {
        this.#node.emit(NodeEvent.StateChanged, {
            isEnabled: this.isEnabled(),
            lastPayload: this.getLastPayload(),
        });
    }
}
