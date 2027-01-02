# Wait Until

The Wait Until node waits for a specific condition to be met or for a timeout to occur before passing on the last received message. This node is useful for pausing the flow of automation until certain criteria are met, such as waiting for a door to close before turning off the lights.

The node waits for one message at a time. If a new message arrives while it is waiting, the new message replaces the waiting one, which is completed without being sent on either output.

## Configuration

### Entities <Badge text="required"/>

- Type: `string`
- Accepts [Mustache Templates](/guides/mustache-templates.md) only for entity type

The entities to watch. The node waits until a change of any of them passes the conditions. If the entity is not found it will be ignored, unless [Check against the current state](#check-against-the-current-state) applies.

The types that can be used are: entity id, substring, and regex.

Spaces around an entity id, blank entries, and repeated entries are ignored. The input fails with an error, and a previous message keeps waiting, when:

- nothing is left to wait for, for example because the only entry is a template that renders blank
- a regex is invalid

#### Examples

- `light.living_room` - Will wait for the entity with the id `light.living_room`
- `motion` - Will wait for any entity that has `motion` in the entity id
- `^light\..*` - Will wait for any entity that starts with `light.`

### Conditions

- Type: `condition tree`

The node waits until a change of one of the entities passes the conditions. Add one with **+ Add Condition**; **+ Add Group**, which nests conditions, appears once there is one. Without conditions, the first change passes.

The conditions are checked when a watched entity changes. A change of anything else they read, such as another entity or a context value, doesn't end the wait by itself.

#### Condition types

- **Triggering entity**: a property of the state of the watched entity being checked, for example `state`, `attributes.brightness` or `last_changed`.
- **Entity State**: a property of another entity's current state.
- **Context**: a `flow` or `global` context value, or a property of the input message (`msg`).
- **JSONata**: an expression that passes only when its result is `true`. `$entity()` returns the state of the watched entity being checked, and the input message's properties can be used by name, such as `payload`.

On this node a value to compare with can also be a property of the input message (`msg`), which is the message that is waiting.

<!-- @include: @snippets/node/conditions.md -->

::: tip Upgrading from Wait Until
The **property**, **comparator** and **value** of an existing node are converted to conditions when a flow is upgraded. Some checks behave differently:

- With the Home Assistant State Boolean value type, `is` never matched and `is not` always matched. They now work as `is true` and `is false`.
- With that value type, `in` and `not in` were case-sensitive. They now ignore case, so `On` counts as true.
- A condition on a missing property fails, including `is not` and `not in`. This includes an entity that is removed.
- The greater than and less than operators only compare numbers. Text such as dates or times always fails; use a JSONata condition for those.
- `is` and `is not` with a `msg`, `flow`, `global` or JSONata number compare as numbers, so `5` matches the state `"5"`.
- `not in` with a value that isn't set now passes instead of reporting an error. So does `is not` with a `msg` property whose parent isn't set.
- `in` and `not in` with a list from `msg`, `flow`, `global`, `entity` or JSONata compare a number in it as a number, so `5` matches the state `"5"`.
- A regular expression with a blank value matched everything. It now matches nothing, and the editor marks the condition as invalid.

:::

### Timeout

- Type: `number`

The amount of time to wait for the conditions to pass before deactivating the node and passing the message object to the second output. If the timeout is equal to zero the node will wait indefinitely for the conditions to pass.

::: warning
If using a Node-RED global or flow context variable in the timeout field it will not update the timeout value if the context value changes after the node has been deployed.
:::

### Check against the current state

- Type: `boolean`

When an input is received it checks the conditions against the current state first, and only waits for a state change if they don't pass. If the entity is not found, the input fails with an error and a previous message keeps waiting.

::: tip INFO
This only applies when the node waits for exactly one entity id, with no substrings or regexes. If the message overrides the entities, the message's list counts, not the configured one.
:::

## Input

### reset

If the received message has this property set to any value, the node stops waiting and clears the timeout. The waiting message is completed without being sent on either output. This also stops a match or timeout that is still building its output.

### payload

- Type: `object`

The properties in the examples below override the node's configuration. Block input overrides ignores all of them.

### Old inputs

::: warning
These inputs will be removed in 2.0. Each still works, and the node logs a warning the first time it gets one.
:::

- `payload.entityId` or `payload.entity_id`, with an optional `payload.entityIdFilterType` of `exact` (the default), `substring`, `regex` or `list`. Use `payload.entities` instead. `payload.entities` wins over them, and `payload.entityId` wins over `payload.entity_id`. A `payload` that is an entity state object has `entity_id`, so it overrides the node's entities.
- `payload.property`, `payload.comparator`, `payload.value` and `payload.valueType`. Use `payload.conditions` instead, which wins over them. Together they replace the node's conditions, and are compared the way [conditions](#conditions) compare. The `in_group`, `does_not_cont`, `is_null` and `is_not_null` comparators give an error. A message with only some of them takes the rest from the node's condition, and gives an error if the node doesn't have exactly one condition that tests the triggering entity.

### payload.conditions

- Type: `object` or `array`

Replaces the node's conditions; the two are never merged. It can be:

- a condition tree, as the node saves it
- a single condition
- a list of conditions, which must all pass

An invalid value gives an error, and a message that is already waiting keeps waiting.

#### Condition format

A group has a `condition` of `and`, `or` or `not`, and its `conditions`. Every other condition has these properties:

| `condition`      | Properties                                                                   |
| ---------------- | ---------------------------------------------------------------------------- |
| `trigger_entity` | `property`, `operator`, `values`, and optionally `cast`                      |
| `entity`         | `entity`, `property`, `operator`, `values`, and optionally `cast`            |
| `context`        | `propertyType` (`msg`, `flow` or `global`), `property`, `operator`, `values` |
| `jsonata`        | `expression`                                                                 |

- `operator` is one of `is`, `is_not`, `gt`, `gte`, `lt`, `lte`, `between`, `in`, `not_in`, `contains`, `does_not_contain`, `starts_with`, `ends_with`, `regex`, `is_true`, `is_false`, `is_null` and `is_not_null`.
- `values` is a list of `{ "value": "...", "valueType": "..." }`. `between` takes two, `in` and `not_in` one or more, `is_true`, `is_false`, `is_null` and `is_not_null` none (`[]`), and the others one. A `value` is always a string. `valueType` is `str`, `num`, `bool`, `msg`, `flow`, `global`, `jsonata` or `entity`.
- `cast` is `string`, `number`, `boolean` or `ha_boolean`.
- A condition or group with `"enabled": false` is ignored.

A single condition:

```json
{
  "conditions": {
    "condition": "trigger_entity",
    "property": "state",
    "operator": "is",
    "values": [{ "value": "on", "valueType": "str" }]
  }
}
```

A list, where all must pass:

```json
{
  "conditions": [
    {
      "condition": "trigger_entity",
      "property": "attributes.temperature",
      "operator": "gt",
      "values": [{ "value": "21", "valueType": "num" }]
    },
    {
      "condition": "entity",
      "entity": "binary_sensor.window",
      "property": "state",
      "operator": "is",
      "values": [{ "value": "off", "valueType": "str" }]
    }
  ]
}
```

A tree:

```json
{
  "conditions": {
    "condition": "or",
    "conditions": [
      {
        "condition": "trigger_entity",
        "property": "state",
        "operator": "in",
        "values": [
          { "value": "open", "valueType": "str" },
          { "value": "opening", "valueType": "str" }
        ]
      },
      {
        "condition": "jsonata",
        "expression": "$entity().attributes.current_position > 50"
      }
    ]
  }
}
```

### Full Payload

```json
{
  "entities": {
    "entity": ["light.living_room", "light.bedroom"],
    "substring": ["light."],
    "regex": ["light.*"]
  },
  "conditions": [
    {
      "condition": "trigger_entity",
      "property": "state",
      "operator": "is",
      "values": [{ "value": "on", "valueType": "str" }]
    }
  ],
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
- `timed out`: `true` when the message is sent from the timed out output, `false` when the conditions passed.
