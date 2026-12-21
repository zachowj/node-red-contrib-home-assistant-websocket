// State Type Boolean casts the state to true or false before it's compared
import {
    ComparatorPropertyType,
    Constraint,
    CustomOutput,
    TargetType,
} from './const';

const statePaths = ['new_state.state', 'old_state.state'];

export const isCastConstraint = (stateType: string, constraint: Constraint) =>
    stateType === 'habool' &&
    constraint.targetType === TargetType.ThisEntity &&
    statePaths.includes(constraint.propertyValue);

export const isCastOutput = (stateType: string, output: CustomOutput) =>
    stateType === 'habool' &&
    output.comparatorPropertyType !== ComparatorPropertyType.Always &&
    statePaths.includes(output.comparatorPropertyValue);
