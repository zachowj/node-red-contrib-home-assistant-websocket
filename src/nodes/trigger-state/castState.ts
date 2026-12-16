// State Type Boolean casts the state to true or false before it's compared
import { ComparatorType } from '../../const';
import {
    ComparatorPropertyType,
    Constraint,
    CustomOutput,
    TargetType,
} from './const';

export const isListComparator = (comparator: string) =>
    comparator === ComparatorType.Includes ||
    comparator === ComparatorType.DoesNotInclude;

const statePaths = ['new_state.state', 'old_state.state'];

export const isCastConstraint = (stateType: string, constraint: Constraint) =>
    stateType === 'habool' &&
    constraint.targetType === TargetType.ThisEntity &&
    statePaths.includes(constraint.propertyValue);

export const isCastOutput = (stateType: string, output: CustomOutput) =>
    stateType === 'habool' &&
    output.comparatorPropertyType !== ComparatorPropertyType.Always &&
    statePaths.includes(output.comparatorPropertyValue);
