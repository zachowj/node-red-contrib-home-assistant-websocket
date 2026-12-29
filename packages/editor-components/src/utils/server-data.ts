import type { ReactiveController, ReactiveControllerHost } from 'lit';

import { getHaDataSource, type HaDataKind } from '../data/ha-data-source.js';

/** Updates the host when its server's data of these kinds changes. */
export class ServerDataController implements ReactiveController {
    private _serverId?: string;

    private _unsubscribe: (() => void)[] = [];

    constructor(
        private readonly _host: ReactiveControllerHost & { serverId: string },
        private readonly _kinds: HaDataKind[],
    ) {}

    hostUpdate(): void {
        const { serverId } = this._host;
        if (serverId === this._serverId) return;
        this.hostDisconnected();
        this._serverId = serverId;
        const source = getHaDataSource();
        if (!serverId || !source) return;
        this._unsubscribe = this._kinds.map((kind) =>
            source.subscribe(serverId, kind, () => this._host.requestUpdate()),
        );
    }

    hostConnected(): void {
        // subscribes again after a move in the document
        this._host.requestUpdate();
    }

    hostDisconnected(): void {
        this._unsubscribe.forEach((stop) => stop());
        this._unsubscribe = [];
        this._serverId = undefined;
    }
}
