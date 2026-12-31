# Events: state

The Events: State node listens for state changes of entities within Home Assistant. It triggers a flow in Node-RED whenever an entity's state changes, allowing you to automate responses to various conditions, like turning on lights when motion is detected or sending a notification when a door is opened.

## Configuration:

### Entity <Badge text="required"/>

- Type: `string`

The entity ID is used to listen for state changes. This can be a entity ID, regex, or a substring. If a regex or substring is used, the node will listen for all entities that match.

Example:

- `light.kitchen` (entity) listens for state changes of the `light.kitchen` entity
- `^light.*` (regex) listens for state changes of all entities that start with `light.`
- `light` (substring) listens for state changes of all entities that contain `light` in the entity ID

Spaces around an entity ID, blank entries, and repeated entries are ignored. At least one entry has to be left, or the node reports an error and doesn't start.

An invalid regex is reported as an error when the flow is deployed, and the node listens for the other entries. Its status shows an error instead of connected or running, until it has something else to show. If there are no other entries, the node doesn't start.

### Conditions

- Type: `condition tree`

Conditions decide which output the message is sent to. Add one with **+ Add Condition**; **+ Add Group**, which nests conditions, appears once there is one. The node has two outputs when it has conditions, **conditions pass** and **conditions fail**, and one output when it has none.

#### Condition types

- **Triggering entity**: a property of the current or previous state of the entity that changed, for example `state`, `attributes.brightness` or `last_changed`.
- **Entity State**: a property of another entity's current state.
- **Context**: a `flow` or `global` context value.
- **JSONata**: an expression that passes only when its result is `true`. `$entity()` and `$prevEntity()` return the current and previous state of the triggering entity.

<!-- @include: @snippets/node/conditions.md -->

::: tip Upgrading from If State
Existing **If State** checks are converted to conditions when a flow is upgraded. Some behave differently:

- With the Home Assistant State Boolean **value type**, `is` was always false and `is not` always passed. They now work as `is true` and `is false`.
- With that value type and a Home Assistant State Boolean or `boolean` state type, `in` never matched and `not in` always passed. They now test the converted state, so with the Home Assistant State Boolean state type, `on` passes `in` and fails `not in`.
- With that value type and a string state, `in` and `not in` were case-sensitive. They now ignore case, so `On` counts as true.
- A `boolean` state type treated any non-empty state as `true`. In the `boolean` cast only `true` and numbers other than zero are `true`, so `on` is `false`. Use the HA boolean cast or `is true` for states such as `on`.
- **Current state equals previous state** and **For** compare the states as Home Assistant sends them, without any conversion.
- A condition on a missing state fails, including `is not` and `not in`.
- The greater than and less than operators only compare numbers. Text such as dates or times always fails; use a JSONata condition for those.
- The `number` cast reads the whole state: `12 W` isn't a number, and an empty state is `0`.
- `is` and `is not` with a `flow`, `global` or JSONata number compare as numbers, so `5` matches the state `"5"`.
- `not in` with a value that isn't set now passes instead of reporting an error.
  :::

### For

- Type: `number`

How long the conditions must have passed before the message is sent. Without conditions, how long the state must not have changed. Blank or `0` sends straight away.

The timer starts when a change of the triggering entity, attributes included, passes the conditions. Later changes that still pass don't restart it, and nothing more is sent until the conditions have failed and passed again. A change that fails them cancels the timer and is sent to the **conditions fail** output.

While the timer runs, conditions on the previous state use the one from before the timer started.

Turning the node's switch off cancels running timers. After it's turned on again, the next change starts fresh.

Changes to other entities, context values or the time don't cancel the timer. Instead, the conditions are checked again when it ends, and the message goes to **conditions fail** if they no longer pass.

This isn't the same check as [current state's For](/node/current-state.md#for), which doesn't wait: it looks once, when a message arrives, at how long ago the entity's state last changed.

::: warning
Output on Connect state changes will not start a timer.
:::

### Use pre-1.0 For

- Type: `boolean`

Shown only on a node that was upgraded from before 1.0 with conditions and a **For** that is above `0` or comes from a variable or expression. **It will be removed in 2.0.**

While it is on, For works as it did before 1.0:

- Only a change of state starts or cancels the timer. A change of attributes only does neither, even with **Current state equals previous state** off.
- The conditions aren't checked again when the timer ends.
- Conditions on the previous state use the one from the change at hand.

To move to the [For](#for) described above, turn it off and select **Done**. The option is then removed and can't be turned on again.

### Ignore state change event

- Type: `boolean`

A list of possible states that will be ignored.

With conditions and a **For** above `0`, **Current state equals previous state** doesn't stop a change of attributes only from starting or cancelling the timer.

### Output on Connect

- Type: `boolean`

Output the current state of each entity once on startup/deploy. Entities that don't exist are skipped. If the node lists only entity IDs, the messages are sent in the order of the list.

<!-- @include: @snippets/node/expose-as.md -->

## Outputs

Value types:

- `event data`: full event object
- `entity id`: entity id of the triggered entity
- `entity state`: entity state of the triggered entity
- `config`: config properties of the node
