# Breaking Changes

## Version 1.0.0

(Upcoming release)

### Retired the Entity node

The Entity node (`ha-entity`) no longer does anything, and 1.0.0 removes it. [Convert your Entity nodes](/help/migration.md#retired-entity-node) before then: once the node type is gone, one Entity node left in a flow stops every flow.

### Dropped Node.js 20 and Node-RED 3

Node.js 22 or newer and Node-RED 4.0.0 or newer are now required.

### Removed `timeSinceChangedMs` from entities

The `timeSinceChangedMs` property is no longer added to entity objects (`msg.data`, `new_state`, `entity`, etc.). Use the new **time since changed (ms)** output property type, or calculate it from `last_changed` in JSONata, for example `$millis() - $toMillis(data.last_changed)`.

### _poll state_ conditions

**If State** and **State Type** are replaced by [conditions](/node/poll-state.md#conditions). Saved flows are upgraded by themselves, and some checks behave differently: see [the upgrade notes](/node/poll-state.md#conditions).

### _trigger: state_ Home Assistant State Boolean

`is` with **Home Assistant State Boolean** never matched and `is not` always matched. The type is now only offered with `in` and `not in`, and saved conditions and custom outputs are migrated:

- `is` becomes `in`, and `is not` becomes `not in`. A former `is not` row now matches only when the state isn't one of the configured boolean values.
- With State Type set to Boolean, rows that compare the state, including `in` and `not in` rows, become `is` or `is not` the boolean value `true`, so rows that never or always matched now follow the state.

Rows that use `<`, `<=`, `>` or `>=` with this type can't be migrated. They are listed with the Home Assistant issues.

### Removed State Type

The **State Type** option has been removed from the _current state_, _events: state_, and _poll state_ nodes. You can now cast the state value using **Output Properties**, but casting before the condition check is no longer supported, except on the _events: state_ and _poll state_ nodes, where the conditions that test an entity's state ([events: state](/node/events-state.md#conditions), [poll state](/node/poll-state.md#conditions)) can cast the value being tested. Choose **Add cast** in the condition's three-dot (⋮) menu.

Previously, casting to a Home Assistant STate Boolean converted the entity state of `"on"` to `true` and `"off"` to `false`, allowing condition checks against boolean values. Now, conditions must compare the state directly to the string values `"on"` or `"off"`.
