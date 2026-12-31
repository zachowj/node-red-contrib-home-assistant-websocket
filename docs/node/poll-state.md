# Poll State

The Poll State node outputs the state of an entity at regular intervals. It can also be configured to trigger at startup and whenever the entity changes state, if desired. This node is useful for regularly checking the status of an entity, ensuring your automations stay up to date with the latest information.

## Configuration

### Entity ID <Badge text="required"/>

The entity id of the entity to poll for.

### Update Interval

- Type: `number`

The amount of time between checking/sending updates. It's at least one second: a shorter interval logs a warning and polls once a second.

### Conditions

- Type: `condition tree`

Conditions decide which output each poll is sent to. Add one with **+ Add Condition**; **+ Add Group**, which nests conditions, appears once there is one. The node has two outputs when it has conditions, **conditions pass** and **conditions fail**, and one output when it has none.

#### Condition types

- **Node entity**: a property of the current state of the entity the node polls, for example `state`, `attributes.brightness` or `last_changed`.
- **Entity State**: a property of another entity's current state.
- **Context**: a `flow` or `global` context value.
- **JSONata**: an expression that passes only when its result is `true`. `$entity()` returns the current state of the entity the node polls.

While Home Assistant isn't running, such as during a restart, a poll is skipped without any output if the node's entity, or the entity of an enabled **Entity State** condition, isn't loaded yet. Once it is running, a condition on a missing entity fails.

<!-- @include: @snippets/node/conditions.md -->

::: tip Upgrading from If State
Existing **If State** checks and the **State Type** are converted to conditions when a flow is upgraded. Some behave differently:

- With the Home Assistant State Boolean **value type**, `is` was always false and `is not` always passed. They now work as `is true` and `is false`.
- With that value type and a Home Assistant State Boolean or `boolean` state type, `in` never matched and `not in` always passed. They now test the converted state, so with the Home Assistant State Boolean state type, `on` passes `in` and fails `not in`.
- With that value type and a string state, `in` and `not in` were case-sensitive. They now ignore case, so `On` counts as true.
- A `boolean` state type treated any non-empty state as `true`. In the `boolean` cast only `true` and numbers other than zero are `true`, so `on` is `false`. Use the HA boolean cast or `is true` for states such as `on`.
- A condition on a missing state fails, including `is not` and `not in`.
- The greater than and less than operators only compare numbers. Text such as dates or times always fails; use a JSONata condition for those.
- The `number` cast reads the whole state: `12 W` isn't a number, and an empty state is `0`.
- `is` and `is not` with a `flow`, `global` or JSONata number compare as numbers, so `5` matches the state `"5"`.
- `not in` with a value that isn't set now passes instead of reporting an error.

:::

### Output on change

- Type: `boolean`

When enabled, the node will output a message whenever the entity's state changes, in addition to the regular polling intervals. This ensures the node responds immediately to state changes that occur between polls, rather than waiting for the next scheduled poll.

::: tip
If you only want output when the entity's state changes (without polling), use the "events: state" or "trigger: state" nodes instead.
:::

### Output on connect

- Type: `boolean`

Output once on startup/deploy then on each interval

<!-- @include: @snippets/node/expose-as.md -->

## Outputs

### topic

- Type: `string`

entity_id of changed entity

### payload

- Type: `object`

The last known state of the entity

## References

- [Home Assistant State Objects](https://home-assistant.io/docs/configuration/state_object/)
