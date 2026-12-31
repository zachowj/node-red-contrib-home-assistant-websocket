# Current State

This node is used to fetch the last known state of any entity within Home Assistant when it receives an input. It’s useful for making decisions based on the current status of entities, such as checking if a light is already on before turning it off, or determining the temperature reading before adjusting the thermostat.

## Configuration

### Entity ID <Badge text="required"/>

- Type: `string`
- Accepts [Mustache Templates](/guides/mustache-templates.md)

The id of the entity to return.

### Conditions

- Type: `condition tree`

Conditions decide which output a message is sent to. Add one with **+ Add Condition**; **+ Add Group**, which nests conditions, appears once there is one. The node has two outputs when it has conditions, **conditions pass** and **conditions fail**, and one output when it has none.

#### Condition types

- **Node entity**: a property of the current state of the node's entity, for example `state`, `attributes.brightness` or `last_changed`.
- **Entity State**: a property of another entity's current state.
- **Context**: a `flow` or `global` context value, or a property of the input message (`msg`).
- **JSONata**: an expression that passes only when its result is `true`. `$entity()` returns the current state of the node's entity, and the input message's properties can be used by name, such as `payload`.

On this node a value to compare with can also be a property of the input message (`msg`).

<!-- @include: @snippets/node/conditions.md -->

::: tip Upgrading from If State
Existing **If State** checks and the **State Type** are converted to conditions when a flow is upgraded. **For** is kept, unless the If State operator was not `is`, `is not`, `in` or `not in`: those never used it, so it is cleared. Some checks behave differently:

- With the Home Assistant State Boolean **value type**, `is` was always false and `is not` always passed. They now work as `is true` and `is false`.
- With that value type and a Home Assistant State Boolean or `boolean` state type, `in` never matched and `not in` always passed. They now test the converted state, so with the Home Assistant State Boolean state type, `on` passes `in` and fails `not in`.
- With that value type and a string state, `in` and `not in` were case-sensitive. They now ignore case, so `On` counts as true.
- A `boolean` state type treated any non-empty state as `true`. In the `boolean` cast only `true` and numbers other than zero are `true`, so `on` is `false`. Use the HA boolean cast or `is true` for states such as `on`.
- A condition on a missing state fails, including `is not` and `not in`.
- The greater than and less than operators only compare numbers. Text such as dates or times always fails; use a JSONata condition for those.
- The `number` cast reads the whole state: `12 W` isn't a number, and an empty state is `0`.
- `is` and `is not` with a `msg`, `flow`, `global` or JSONata number compare as numbers, so `5` matches the state `"5"`.
- `not in` with a value that isn't set now passes instead of reporting an error.

:::

### For

- Type: `number`

For checks how long ago the entity's **state** last changed (its `last_changed`), once, when a message arrives. If the conditions pass but the state changed within that time, the message is sent to **conditions fail**.

It doesn't wait, and it doesn't measure how long the conditions have been true. A change of attributes doesn't restart it: with `brightness` is `100` and `state` is `on`, for 5 minutes, a light that came on an hour ago and was brightened a second ago passes.

For is used only when an enabled condition, not inside a disabled group, tests the **Node entity**'s `state` with an operator other than greater than, less than, their `or equal` forms or `between`. It then applies to the conditions as a whole. So it is ignored when:

- there are no conditions
- the state is only compared by order, such as `state` greater than `20`
- the conditions only test attributes or other properties, other entities, context or `msg`
- the only conditions are JSONata

A For that is blank or `0` isn't checked. While For is ignored the field is hidden, and it keeps its value.

To act when something has been true for a while, such as "stays below 20 for 10 minutes", use the [events: state](/node/events-state.md#for) node, whose For is a timer.

### Block Input Overrides

- Type: `boolean`
- Default: `false`

Stop `msg.payload` values from overriding local config

## Inputs

### payload.entityId

- Type : `string`

  Overrides or sets the entity id for which the current state is being fetched

  `payload.entity_id` works too. `payload.entityId` wins when both are set.

## Outputs

Value types:

- `entity`: full entity object
- `entity id`: entity id of the triggered entity
- `entity state`: entity state of the triggered entity
- `config`: config properties of the node

## References

- [Home Assistant State Objects](https://home-assistant.io/docs/configuration/state_object/)
