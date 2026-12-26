import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

import { type WebSocket, WebSocketServer } from 'ws';

const HA_VERSION = '2026.12.0';

export const entityId = (index: number) => `sensor.profile_${index}`;

const attributes = (index: number) => ({
    friendly_name: `Profile sensor ${index}`,
    unit_of_measurement: 'W',
    device_class: 'power',
    state_class: 'measurement',
});

const RESULTS: Record<string, unknown> = {
    'auth/current_user': { id: 'profile', is_admin: true },
    get_config: { components: [], state: 'RUNNING' },
    get_services: { light: { turn_on: { fields: {} } } },
};

const result = (type: string) =>
    RESULTS[type] ?? (type.endsWith('/list') ? [] : null);

/** A Home Assistant with only what the client needs to connect. */
export class FakeHomeAssistant {
    readonly #server: WebSocketServer;
    #socket?: WebSocket;
    #entitiesId?: number;
    #eventsId?: number;

    private constructor(server: WebSocketServer, entities: number) {
        this.#server = server;
        server.on('connection', (socket) => {
            this.#socket = socket;
            this.#send({ type: 'auth_required', ha_version: HA_VERSION });
            socket.on('message', (data) =>
                this.#onMessage(JSON.parse(data.toString()), entities),
            );
        });
    }

    static async start(entities: number): Promise<FakeHomeAssistant> {
        const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
        await once(server, 'listening');
        return new FakeHomeAssistant(server, entities);
    }

    get url(): string {
        const { port } = this.#server.address() as AddressInfo;
        return `http://127.0.0.1:${port}`;
    }

    get isSubscribed(): boolean {
        return !!this.#entitiesId && !!this.#eventsId;
    }

    #send(message: object) {
        this.#socket!.send(JSON.stringify(message));
    }

    #onMessage(
        message: { id: number; type: string; event_type?: string },
        entities: number,
    ) {
        if (message.type === 'auth') {
            this.#send({ type: 'auth_ok', ha_version: HA_VERSION });
            return;
        }
        this.#send({
            id: message.id,
            type: 'result',
            success: true,
            result: result(message.type),
        });
        if (message.type === 'subscribe_entities') {
            const lc = Date.now() / 1000;
            const a = Object.fromEntries(
                Array.from({ length: entities }, (_, index) => [
                    entityId(index),
                    { s: '0', a: attributes(index), c: 'initial', lc },
                ]),
            );
            this.#send({ id: message.id, type: 'event', event: { a } });
            this.#entitiesId = message.id;
        } else if (message.event_type === 'state_changed') {
            this.#eventsId = message.id;
        }
    }

    #entityUpdate(index: number, state: string) {
        const update = { s: state, c: `c${state}`, lc: Date.now() / 1000 };
        return {
            id: this.#entitiesId,
            type: 'event',
            event: { c: { [entityId(index)]: { '+': update } } },
        };
    }

    /** One change, as Home Assistant sends it to both subscriptions. */
    change(index: number, value: number) {
        const time = new Date().toISOString();
        const context = { id: `c${value}`, parent_id: null, user_id: null };
        const state = (value: number) => ({
            entity_id: entityId(index),
            state: String(value),
            attributes: attributes(index),
            last_changed: time,
            last_updated: time,
            context,
        });
        this.#send({
            id: this.#eventsId,
            type: 'event',
            event: {
                event_type: 'state_changed',
                data: {
                    entity_id: entityId(index),
                    old_state: state(value - 1),
                    new_state: state(value),
                },
                origin: 'LOCAL',
                time_fired: time,
                context,
            },
        });
        this.#send(this.#entityUpdate(index, String(value)));
    }

    /**
     * Updates only the entity subscription, with all states in one message.
     * The client gets no `state_changed` event to fall back on.
     */
    updateEntity(index: number, states: string[]) {
        this.#send(states.map((state) => this.#entityUpdate(index, state)));
    }

    /** Resolves once Node-RED has read everything sent before this. */
    async drained() {
        const pong = once(this.#socket!, 'pong');
        this.#socket!.ping();
        await pong;
    }

    close() {
        for (const socket of this.#server.clients) socket.terminate();
        this.#server.close();
    }
}
