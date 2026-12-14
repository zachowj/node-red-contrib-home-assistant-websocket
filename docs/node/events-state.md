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

### Conditions

- Type: `condition tree`

Conditions decide which output the message is sent to. Add one with **+ Add Condition**; **+ Add Group**, which nests conditions, appears once there is one. The node has two outputs when it has conditions, **conditions pass** and **conditions fail**, and one output when it has none.

Conditions are combined in groups, and groups can be nested:

| Group | Passes when          |
| ----- | -------------------- |
| `and` | all conditions pass  |
| `or`  | any condition passes |
| `not` | no condition passes  |

A group without conditions is ignored.

#### Condition types

- **Triggering entity**: a property of the current or previous state of the entity that changed, for example `state`, `attributes.brightness` or `last_changed`.
- **Entity State**: a property of another entity's current state.
- **Context**: a `flow` or `global` context value.
- **JSONata**: an expression that passes only when its result is `true`. `$entity()` and `$prevEntity()` return the current and previous state of the triggering entity.

#### Operators

| Operator                                               | Passes when the value                                                                                                   |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `is`, `is not`                                         | equals, or doesn't equal, the given value. Compared as numbers if the value is one.                                     |
| `greater than`, `less than` and their `or equal` forms | compares that way as a number                                                                                           |
| `between`                                              | is between two numbers, including both                                                                                  |
| `in`, `not in`                                         | equals one of, or none of, the given values or the items of a list                                                      |
| `contains`, `starts with`, `ends with`                 | has that text in it, at its start or at its end                                                                         |
| `regex`                                                | matches the regular expression                                                                                          |
| `is true`, `is false`                                  | is, or isn't, `true` or one of the server's [State Boolean](/node/config-server.md#state-boolean) values, ignoring case |

A value can be a `string`, `number`, `boolean` or JSONata expression, a `flow` or `global` context value, or a property of the current (`entity.`) or previous (`prevEntity.`) state of the triggering entity.

#### Cast

**Triggering entity** and **Entity State** conditions can have a **Cast**, added with **Add cast** in the condition's menu. It converts the value being tested to a `string`, `number`, `boolean` or HA boolean before the operator is applied. It doesn't convert the values it is compared with.

#### Missing data and errors

A condition fails when the entity doesn't exist, the property isn't set, or there is no previous state, whatever the operator. Put it in a `not` group to make it pass instead.

An error, such as an invalid JSONata or regular expression, is reported by the node and no message is sent on either output.

::: tip Upgrading from If State
Existing **If State** checks are converted to conditions when a flow is upgraded. Some behave differently:

- `is` with a Home Assistant State Boolean state type was always false. It now works.
- A `boolean` state type treated any non-empty state as `true`. In the `boolean` cast only `true` and numbers other than zero are `true`, so `on` is `false`. Use the HA boolean cast or `is true` for states such as `on`.
- **Current state equals previous state** and **For** compare the states as Home Assistant sends them, without any conversion.
- A condition on a missing state fails, including `is not` and `not in`.
- `in` and `not in` (before, **in** and **not in**) with a `flow`, `global`, `entity.` or JSONata value that is text now need the whole text to match. Before, a part of it was enough. Use a list instead, or the `contains` operator.
- The greater than and less than operators only compare numbers. Text such as dates or times always fails; use a JSONata condition for those.
- The `number` cast reads the whole state: `12 W` isn't a number, and an empty state is `0`.
- `is` and `is not` with a `flow`, `global` or JSONata number compare as numbers, so `5` matches the state `"5"`.
- `not in` with a value that isn't set now passes instead of reporting an error.
  :::

### For

- Type: `number`

An amount of time an entity's state needs to be in that state before triggering.

With conditions, the timer starts when they pass, and a change of state that fails them cancels it and is sent to the **conditions fail** output straight away. A change that leaves the state the same, such as of an attribute only, neither starts nor cancels the timer. The conditions aren't checked again when the timer ends, and changes to other entities or to context values don't cancel it.

::: warning
Output on Connect state changes will not start a timer.
:::

### Ignore state change event

- Type: `boolean`

A list of possible states that will be ignored.

### Output on Connect

- Type: `boolean`

Output once on startup/deploy

<!-- @include: @snippets/node/expose-as.md -->

## Outputs

Value types:

- `event data`: full event object
- `entity id`: entity id of the triggered entity
- `entity state`: entity state of the triggered entity
- `config`: config properties of the node
