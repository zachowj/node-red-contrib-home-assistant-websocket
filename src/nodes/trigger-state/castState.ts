import { ComparatorType } from '../../const';

export { isCastConstraint, isCastOutput } from '../../helpers/migrate';

export const isListComparator = (comparator: string) =>
    comparator === ComparatorType.Includes ||
    comparator === ComparatorType.DoesNotInclude;
