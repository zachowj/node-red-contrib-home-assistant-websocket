// What trigger-state's editor stores, as pure functions
import { statePaths } from '@ha-websocket/editor-components/state-comparisons';

import type { Constraint, CustomOutput } from './const';

export const inputCount = (enableInput: boolean) => (enableInput ? '1' : '0');

/** The conditions to store: a state's property path is the state's own. */
export const savedConstraints = (constraints: Constraint[]): Constraint[] =>
    constraints.map((constraint) => ({
        ...constraint,
        propertyValue:
            statePaths[constraint.propertyType] ?? constraint.propertyValue,
    }));

/** The outputs to store: a state's property path is the state's own. */
export const savedOutputs = (outputs: CustomOutput[]): CustomOutput[] =>
    outputs.map((output) => ({
        ...output,
        comparatorPropertyValue:
            statePaths[output.comparatorPropertyType] ??
            output.comparatorPropertyValue,
    }));
