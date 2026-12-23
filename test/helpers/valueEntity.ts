import ValueEntityController from '../../src/common/valueEntity/ValueEntityController';
import ValueEntityOutputController from '../../src/common/valueEntity/ValueEntityOutputController';
import { ValueRule } from '../../src/common/valueEntity/ValueRule';

/**
 * The value entity module's controllers bound to one value rule, for tests
 * that construct a node's controller directly.
 */
export function valueEntityControllers(rule: ValueRule) {
    class Controller extends ValueEntityController {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        constructor(props: any) {
            super({ ...props, rule });
        }
    }
    return { Controller, OutputController: ValueEntityOutputController };
}
