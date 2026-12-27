import { BaseNode } from '../../types/nodes';
import OutputController, {
    OutputControllerConstructor,
} from '../controllers/OutputController';
import { OutputData } from '../services/TypedInputService';
import ExposedNode from './ExposedNode';

export interface ExposedOutputControllerConstructor<
    T extends BaseNode,
> extends Omit<OutputControllerConstructor<T>, 'status'> {
    exposedNode: ExposedNode;
}

/** An `OutputController` for an exposed node. Its handlers check `isEnabled` */
export default class ExposedOutputController<
    T extends BaseNode = BaseNode,
    E extends OutputData = OutputData,
> extends OutputController<T, E> {
    readonly #exposedNode: ExposedNode;

    constructor(props: ExposedOutputControllerConstructor<T>) {
        super({ ...props, status: props.exposedNode.status });
        this.#exposedNode = props.exposedNode;
    }

    protected get isEnabled(): boolean {
        return this.#exposedNode.isEnabled;
    }
}
