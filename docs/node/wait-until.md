# Wait Until

The Wait Until node waits for a specific condition to be met or for a timeout to occur before passing on the last received message. This node is useful for pausing the flow of automation until certain criteria are met, such as waiting for a door to close before turning off the lights.

The node waits for one message at a time. If a new message arrives while it is waiting, the new message replaces the waiting one, which is completed without being sent on either output.

## Configuration

### Entities <Badge text="required"/>

- Type: `string`
- Accepts [Mustache Templates](/guides/mustache-templates.md) only for entity type

A list of entities to wait for the condition to be met. The node will wait for any of the entities to meet the condition. If the entity is not found it will be ignored, unless [Check against the current state](#check-against-the-current-state) applies.

The types that can be used are: entity id, substring, and regex.

Spaces around an entity id, blank entries, and repeated entries are ignored. The input fails with an error, and a previous message keeps waiting, when:

- nothing is left to wait for, for example because the only entry is a template that renders blank
- a regex is invalid

#### Examples

- `light.living_room` - Will wait for the entity with the id `light.living_room`
- `motion` - Will wait for any entity that has `motion` in the entity id
- `^light\..*` - Will wait for any entity that starts with `light.`

### Wait Until <Badge text="required"/>

- Type: `string`

The `property` field will be checked against the `value` field using the comparator.

### Timeout

- Type: `number`

The amount of time to wait for the condition to become true before deactivating the node and passing the message object to the second output. If the timeout is equal to zero the node will wait indefinitely for the condition to be met.

::: warning
If using a Node-RED global or flow context variable in the timeout field it will not update the timeout value if the context value changes after the node has been deployed.
:::

### Check against the current state

- Type: `boolean`

When an input is received it will check the comparator against the current state first, and only wait for a state change if it doesn't match. If the entity is not found, the input fails with an error and a previous message keeps waiting.

::: tip INFO
This only applies when the node waits for exactly one entity id, with no substrings or regexes. If the message overrides the entities, the message's list counts, not the configured one.
:::

## Input

### reset

If the received message has this property set to any value, the node stops waiting and clears the timeout. The waiting message is completed without being sent on either output. This also stops a match or timeout that is still building its output.

### payload

- Type: `object`

The properties in the examples below override the node's configuration. `payload.entity_id`, `payload.entityId` and `payload.entityIdFilterType` are not supported: a message that has one is rejected with an error. This includes a `payload` that is an entity state object, as it has `entity_id`, so change or delete it before this node, or turn on Block input overrides.

### Example

### Full Payload

```json
{
  "entities": {
    "entity": ["light.living_room", "light.bedroom"],
    "substring": ["light."],
    "regex": ["light.*"]
  },
  "property": "state",
  "comparator": "is",
  "value": "on",
  "valueType": "str",
  "timeout": 10,
  "timeoutUnits": "seconds",
  "checkCurrentState": false
}
```

#### Override with a Single Entity

```json
{
  "entities": "light.living_room"
}
```

#### Override with a Several Entities

```json
{
  "entities": ["light.living_room", "light.bedroom"]
}
```

## Output

Value types:

- `entity`: entity data of the triggered entity. When the timeout occurs, it is the entity's current state if the node was waiting for exactly one entity id, from the configuration or the message, and `undefined` otherwise.
- `config`: config properties of the node
- `timed out`: `true` when the message is sent from the timed out output, `false` when the condition was met.
