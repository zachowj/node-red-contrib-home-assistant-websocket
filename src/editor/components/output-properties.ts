import { OutputProperty } from '../types';

/** For the `outputProperties` default of a node: every row names a property. */
export function validate(value: string): boolean {
    return (
        value === undefined ||
        (Array.isArray(value) &&
            !value.some(
                (output: OutputProperty) => output.property.length === 0,
            ))
    );
}
