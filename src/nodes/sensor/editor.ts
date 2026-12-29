import { EntityType, NodeType } from '../../const';
import { sensorEntityEditor } from '../../editor/valueEntity';

export default sensorEntityEditor({
    type: NodeType.Sensor,
    entityType: EntityType.Sensor,
    icon: 'font-awesome/fa-genderless',
    labelKey: 'ha-sensor.node.name',
});
