import { describe, expect, it } from 'vitest';

import {
    AfterCommit,
    BeforeCommit,
    LazySnapshot,
    makeState,
    makeStates,
} from './state-map';

describe.each([
    ['before commit', BeforeCommit],
    ['after commit', AfterCommit],
    ['lazy snapshot', LazySnapshot],
])('%s state map model', (_name, StateMap) => {
    it('returns current state while keeping earlier snapshots stable', () => {
        const states = new StateMap(makeStates(2));
        const snapshot = states.getStates();
        const updated = makeState(0, '1');

        states.update(updated);

        expect(states.getState(updated.entity_id)?.state).toBe('1');
        expect(states.getStates()[updated.entity_id].state).toBe('1');
        expect(snapshot[updated.entity_id].state).toBe('0');
        expect(states.getStates()['sensor.benchmark_1'].state).toBe('0');
    });
});

it('reuses lazy snapshots until a state update', () => {
    const states = new LazySnapshot(makeStates(1));
    const snapshot = states.getStates();
    expect(states.getStates()).toBe(snapshot);

    states.update(makeState(0, '1'));

    expect(states.getStates()).not.toBe(snapshot);
    expect(states.getStates()).toBe(states.getStates());
});
