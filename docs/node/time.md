# Time

The Time node can be scheduled to trigger at a specific future date and time, based on a Home Assistant entity. This node is useful for creating time-based automations, such as triggering a notification or alarm at a specific hour.

## Configuration

### Entity Id

- Type: `string`

A Home Assistant entity to be used when scheduling the node.

### Property

- Type: `string`

Which property of the entity object to use to schedule the node.

example properties:

- <code>entity_id</code>
- <code>state</code>
- <code>attributes.date</code>
- <code>last_updated</code>

example values for the property:

- <code>2020-12-31T02:47:54.837Z</code>
- <code>13:40</code>
- <code>23:59:02</code>

### Offset

- Type: `number`

A negative or positive number that will be added to the scheduled time.

### Randomize time within the offset

- Type: `boolean`

When selected the time to trigger will be random selected from the scheduled time to the +/- offset.

### Repeat Daily

- Type: `boolean`

If selected the node will only use the time portion of the date string to schedule the node and will trigger at that time each day. Otherwise, the node will only trigger once at the given day and time.

### Ignore unknown and unavailable

- Type: `boolean`

When selected nothing is scheduled, and no error is reported, while the value of the property is `unknown` or `unavailable`, or the property is missing from an entity with one of those states. The node status shows which. A time that was already scheduled is cancelled, so it is lost if the entity is still unavailable when it would have fired. The node schedules again once the entity has a time.

A missing property on any other entity, an entity that doesn't exist and other invalid values still report an error.

<!-- @include: @snippets/node/expose-as.md -->

## Outputs

The message is built from the [output properties](/guides/output-properties.md). By default:

- `msg.payload`: the state of the entity
- `msg.data`: the entity object
- `msg.topic`: the entity id
