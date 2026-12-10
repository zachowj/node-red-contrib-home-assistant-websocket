import { HassEntityState, HassEntityStates } from 'home-assistant-js-websocket';
import { cloneDeep } from 'lodash';

export interface StateMap {
    update(state: HassEntityState): void;
    getState(entityId: string): Readonly<HassEntityState> | undefined;
    getStates(): Readonly<HassEntityStates>;
}

export class BeforeCommit implements StateMap {
    private states: HassEntityStates;

    constructor(states: HassEntityStates) {
        this.states = states;
    }

    update(state: HassEntityState): void {
        this.states[state.entity_id] = state;
    }

    getState(entityId: string): HassEntityState | undefined {
        return cloneDeep(this.states[entityId]);
    }

    getStates(): HassEntityStates {
        return cloneDeep(this.states);
    }
}

export class AfterCommit implements StateMap {
    private states: HassEntityStates;

    constructor(states: HassEntityStates) {
        this.states = states;
    }

    update(state: HassEntityState): void {
        this.states = { ...this.states, [state.entity_id]: state };
    }

    getState(entityId: string): Readonly<HassEntityState> | undefined {
        return this.states[entityId];
    }

    getStates(): Readonly<HassEntityStates> {
        return this.states;
    }
}

export class LazySnapshot implements StateMap {
    private states: HassEntityStates;
    private updates = new Map<string, HassEntityState>();

    constructor(states: HassEntityStates) {
        this.states = states;
    }

    update(state: HassEntityState): void {
        this.updates.set(state.entity_id, state);
    }

    getState(entityId: string): Readonly<HassEntityState> | undefined {
        return this.updates.get(entityId) ?? this.states[entityId];
    }

    getStates(): Readonly<HassEntityStates> {
        if (this.updates.size > 0) {
            const snapshot = { ...this.states };
            for (const [entityId, state] of this.updates) {
                snapshot[entityId] = state;
            }
            this.states = snapshot;
            this.updates.clear();
        }
        return this.states;
    }
}

export function makeState(index: number, value: string): HassEntityState {
    return {
        entity_id: `sensor.benchmark_${index}`,
        state: value,
        attributes: {
            friendly_name: `Benchmark sensor ${index}`,
            unit_of_measurement: '°C',
            device_class: 'temperature',
            metadata: { source: 'benchmark', samples: [1, 2, 3] },
        },
        last_changed: '2026-01-01T00:00:00.000Z',
        last_updated: '2026-01-01T00:00:00.000Z',
        context: { id: 'benchmark', user_id: null, parent_id: null },
    };
}

export function makeStates(count: number): HassEntityStates {
    return Object.fromEntries(
        Array.from({ length: count }, (_, index) => {
            const state = makeState(index, '0');
            return [state.entity_id, state];
        }),
    );
}
