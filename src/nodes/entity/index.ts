import { RED } from '../../globals';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { Status, SwitchEntityStatus } from '../../helpers/status';
import { checkValidServerConfig } from '../../helpers/utils';
import { BaseNode, BaseNodeConfig } from '../../types/nodes';
import Sensor from './sensor-controller';
import Switch from './switch-controller';

type EntityNodeProperties = BaseNodeConfig & {
    entityType: string;
};

interface EntityNode extends BaseNode {
    config: EntityNodeProperties;
}

export default function entityNode(
    this: EntityNode,
    config: EntityNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);
    checkValidServerConfig(this, this.config.server);
    switch (this.config.entityType) {
        case 'binary_sensor':
        case 'sensor': {
            const status = new Status(this);
            this.controller = new Sensor({
                node: this,
                config: this.config,
                RED,
                status,
            });

            break;
        }
        case 'switch': {
            const status = new SwitchEntityStatus(this);
            this.controller = new Switch({
                node: this,
                config: this.config,
                RED,
                status,
            });
            break;
        }
        default:
            this.status({ text: 'Error' });
            throw new Error(`Invalid entity type: ${this.config.entityType}`);
    }
}
