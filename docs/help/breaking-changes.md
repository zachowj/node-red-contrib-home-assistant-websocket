# Breaking Changes

## Version 1.0.0

(Upcoming release)

This page covers upgrades from 0.80 or newer. If you're on an older version, also read the [0.80.0 changelog](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/blob/main/CHANGELOG.md#0800-2025-11-11) and the entries before it.

### Finding affected nodes

The Home Assistant sidebar lists an **upgrade notice** for each node that may behave differently after the upgrade, and the **Update HA Nodes** dialog marks those nodes before you update them. A node that receives an old message input, such as `msg.payload.service`, is listed too, once it arrives.

Dismiss a notice with its **×** button once you have checked the node. A node with a notice may still work as before: the notice comes from its saved settings, not from your Home Assistant. A dismissed notice about an old message input comes back if the input arrives again. Notices and dismissals are kept in the [context store](/getting-started.md#context-storage), so they are lost on restart without a persistent one.

Not every change below gets a notice: some depend on your messages or your other nodes.

### Requirements

- **Node.js** 22 or newer. Node.js 20 is no longer supported.
- **Node-RED** 4.0.0 or newer. Node-RED 3 is no longer supported.
- **Home Assistant** 2026.4 or newer. On an older version the server doesn't connect, and gives an error that names the version it needs.
- **[Node-RED custom integration](https://github.com/zachowj/hass-node-red)** 5.1.0 or newer. With an older version, the nodes and features that use it give an error that names the version they need. The other nodes keep working.

### You must act

#### Retired the Entity node

The Entity node (`ha-entity`) no longer does anything: it only shows an error status and logs how to convert it. It stays installed so that a leftover one does not stop your other flows. [Convert your Entity nodes](/help/migration.md#retired-entity-node) to get their Home Assistant entities back.

#### _action_ `payload.domain` and `payload.service`

A message with `msg.payload.domain` or `msg.payload.service` now gives an error and nothing is called. Use `msg.payload.action` instead: `{ "domain": "light", "service": "turn_on" }` becomes `{ "action": "light.turn_on" }`. If only one of them was sent and the node filled in the other, send the full action name.

The _sent data_ output of an _action_ node has a `domain` and a `service`. If it is set to `msg.payload`, a second _action_ node after it gives this error too: output it to another property, or turn on Block Input Overrides in the second node.

With [Block Input Overrides](/node/action.md#block-input-overrides) on, `msg.payload` is ignored as before, so there is no error.

### May behave differently

#### Saved state needs a persistent context store

Since 0.84.0, which nodes are enabled, the last values of entities and hidden issues are kept in Node-RED's [context storage](/getting-started.md#context-storage) instead of the package's own file. Node-RED's default store only keeps them in memory. Without a persistent store:

- An upgraded node gets the values from the old file again on every restart, so later changes are lost. A node you have turned off with its switch since upgrading is on again, for example.
- A new install starts empty after a restart.

A persistent store that isn't the default is picked up by itself when it is the only `localfilesystem` store and the default keeps data in memory only.

The Home Assistant community app doesn't set up a persistent store, so [add one yourself](/getting-started.md#context-storage).

#### State Type no longer casts the state in messages

Since 0.83.0, State Type doesn't change the state in `msg.data`, `entity` or `prevEntity`: it stays text, as Home Assistant sends it. To get a number or a boolean, cast the entity state in **Output Properties**.

#### _action_ `msg.payload.target`

Each target type in the message, such as `entity_id` or `area_id`, now replaces the one set in the node. Before, the two lists were merged by position, so some of the node's targets could stay. An empty list now clears that target type. Types the message doesn't name keep the node's targets.

#### _action_ queued calls

With the queue set to all calls, the calls made while disconnected are now sent oldest first. Before, the newest was sent first.

#### _events: all_ client events

A node that listens to all events, or to client events, now also outputs `connecting`, `connected`, `disconnected` and `error`. `connecting` repeats while Home Assistant is unreachable. Check the `event_type` if the flow after it expects only other events. See [Client Events](/node/events-all.md#client-events).

#### `is` and `is not` with a number

Since 0.80.2, a value of type number is compared as a number, so `30` matches the state `"30"`. Before, it never matched.

#### Rejected entity updates

Since 0.84.0, when Home Assistant rejects an update from a node such as _sensor_ or _binary sensor_, the node reports an error, which a Catch node gets, instead of only logging it. The rejected value isn't sent again.

#### _update config_ settings that don't fit the entity type

Since 0.89.0, sending a setting that doesn't fit the entity type, such as a number limit to a sensor, gives an [error](/node/update-config.md#inputs) and nothing is updated. Before, the setting was ignored.

#### _poll state_ intervals under a second

A node with an update interval under one second now polls once a second, and logs a warning.

#### _get history_ dates from a message

With **Use Relative Time** on, a `msg.payload.startDate` or `endDate` is now used, and the relative time isn't. If only one of them is sent, the other date comes from the node. Before, both were ignored.

#### `$areaEntities()` in JSONata

An entity with its own area is no longer also listed in its device's area.

#### _sensor_ and _binary sensor_ set while offline

A set while Home Assistant is disconnected, or while the custom integration isn't loaded or installed, no longer gives an error, so a Catch node no longer gets one. The value is saved, and is sent later only with **Resend** on. See Set while offline for [sensor](/node/sensor.md#set-while-offline) and [binary sensor](/node/binary-sensor.md#set-while-offline).

#### _poll state_ conditions

**If State** and **State Type** are replaced by [conditions](/node/poll-state.md#conditions). Saved flows are upgraded by themselves, and some checks behave differently: see [the upgrade notes](/node/poll-state.md#conditions).

For example, an `in` or `not in` check with the **Home Assistant State Boolean** value type can give a different result: a string state is now matched ignoring case, and a state converted to a boolean is now tested, where `in` never matched and `not in` always passed.

#### _current state_ conditions

**If State** and **State Type** are replaced by [conditions](/node/current-state.md#conditions). Saved flows are upgraded by themselves, and some checks behave differently: see [the upgrade notes](/node/current-state.md#conditions).

For example, an `in` or `not in` check with the **Home Assistant State Boolean** value type can give a different result: a string state is now matched ignoring case, and a state converted to a boolean is now tested, where `in` never matched and `not in` always passed.

#### _current state_ entity ID from a message

When a message has both `payload.entityId` and `payload.entity_id`, `payload.entityId` now wins. Before, `payload.entity_id` did. A message with only one of them works as before. See [Inputs](/node/current-state.md#inputs).

#### _events: state_ conditions

**If State** and **State Type** are replaced by [conditions](/node/events-state.md#conditions). Saved flows are upgraded by themselves, and some checks behave differently: see [the upgrade notes](/node/events-state.md#conditions).

#### _wait until_ conditions

The **property**, **comparator** and **value** are replaced by [conditions](/node/wait-until.md#conditions). Saved flows are upgraded by themselves, and some checks behave differently: see [the upgrade notes](/node/wait-until.md#conditions).

For the old message inputs, see [_wait until_ old message inputs](#wait-until-old-message-inputs).

#### _get entities_ label rules

A rule with `is not` or `does not include` now matches only when none of the entity's labels, its device's or its area's match, so it also finds entities without labels. Before, one other label was enough.

#### _get entities_ state rules

Rules that test an entity's state object now compare values the way conditions do, for saved rules and for `msg.payload.rules`. Some rules find different entities, including those that compare dates with greater than or less than: see [the upgrade notes](/node/get-entities.md#conditions).

#### _get entities_ device and floor rules

A rule with `is not` now also finds a `null` value, such as the `name_by_user` of a device that was never renamed, and a floor `level` of `0`. Before, neither matched any rule. A floor `level` typed as text now matches the number, which it never did.

#### _get entities_ `timeSinceChangedMs`

The entities _get entities_ outputs no longer have `timeSinceChangedMs`: work it out from `last_changed`. Most saved rules that compared it are converted to a JSONata condition, and the ones that aren't are listed with the Home Assistant issues. Rules in `msg.payload.rules` and your own JSONata need `last_changed` instead.

#### _trigger: state_ Home Assistant State Boolean

`is` with **Home Assistant State Boolean** never matched and `is not` always matched. The type is now only offered with `in` and `not in`, and saved conditions and custom outputs are migrated:

- `is` becomes `in`, and `is not` becomes `not in`. A former `is not` row now matches only when the state isn't one of the configured boolean values.
- With State Type set to Boolean, rows that compare the state, including `in` and `not in` rows, become `is` or `is not` the boolean value `true`, so rows that never or always matched now follow the state.

Rows that use `<`, `<=`, `>` or `>=` with this type can't be migrated. They are listed with the Home Assistant issues.

#### Blank, repeated and invalid entities

_events: state_ and _trigger: state_ handle their list of entities differently:

- A blank entry no longer matches every entity. A node with only blank entries reports that an entity is required and doesn't start.
- An entity ID that is listed more than once sends one message, not one for each time it is listed.
- With **Output on Connect**, the messages are sent in the order of the list when it has only entity IDs.

_wait until_ handles its list of entities differently:

- A template that renders blank no longer matches every entity. With nothing else to wait for, the input fails instead of waiting or timing out.
- An invalid regex fails the input.
- A message that narrows the list to one entity now gets the [current state check](/node/wait-until.md#check-against-the-current-state), so it can pass at once or fail with "not found".

### Handled for you

#### _action_ `entity_id` as a target

Some actions, such as `logbook.log`, take `entity_id` as an action field, not as a target. A single entity in **Targets**, or a string in `msg.payload.target.entity_id`, is still sent in the data when the data has no `entity_id`, with a warning in the log. A list stays in the targets, so the call fails if the action takes a single entity. **This will be removed in 2.0.** Remove the entity from the targets and set `entity_id` in the action fields or the data.

The nodes to check are listed with the Home Assistant issues, but not those that get the action or the target from a message, or whose data isn't plain JSON, such as a JSONata expression. A node that receives `msg.payload.target.entity_id` and moves it is listed too, once it arrives.

#### _get entities_ `msg.payload.rules`

`msg.payload.rules` still works, with a warning in the log. **It will be removed in 2.0.** Use [`msg.payload.conditions`](/node/get-entities.md#payload) instead.

#### _wait until_ old message inputs

`msg.payload.entityId`, `entity_id`, `entityIdFilterType`, `property`, `comparator`, `value` and `valueType` still work, with a warning in the log. **They will be removed in 2.0.** Use [`msg.payload.entities`](/node/wait-until.md#payload) and [`msg.payload.conditions`](/node/wait-until.md#payload-conditions) instead:

- `{ "entityId": "light.kitchen" }` becomes `{ "entities": "light.kitchen" }`
- `{ "entityId": "kitchen", "entityIdFilterType": "substring" }` becomes `{ "entities": { "substring": ["kitchen"] } }`, and the same for `regex`
- `{ "entityId": ["light.kitchen", "light.hall"], "entityIdFilterType": "list" }` becomes `{ "entities": ["light.kitchen", "light.hall"] }`
- `{ "comparator": "is", "value": "on" }` becomes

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

The comparators `in_group`, `does_not_cont`, `is_null` and `is_not_null`, which the editor never offered, now give an error.

The old comparison keys are now compared the way [conditions](/node/wait-until.md#conditions) compare. A message with only some of `property`, `comparator`, `value` and `valueType` takes the rest from the node's condition, and gives an error if the node doesn't have exactly one condition that tests the triggering entity.

#### _events: state_ For

With conditions, [For](/node/events-state.md#for) now means that the conditions have passed for that long. Before, only a change of state could start or cancel the timer.

Upgraded nodes that this would affect keep the old behavior, with [Use pre-1.0 For](/node/events-state.md#use-pre-1-0-for) turned on. **The option will be removed in 2.0.** New nodes don't have it, and for them:

- A change of attributes only can start or cancel the timer, even with **Current state equals previous state** ignored. After a deploy, the first one can start it for an entity that already passes the conditions.
- Conditions on the previous state use the one from before the timer started.
- The conditions are checked again when the timer ends, and the message goes to **conditions fail** if they no longer pass.

Nodes without conditions, or with a blank or `0` For, work as before.

#### Removed State Type

The **State Type** option has been removed from the _current state_, _events: state_, and _poll state_ nodes. You can now cast the state value using **Output Properties**, and the conditions that test an entity's state ([current state](/node/current-state.md#conditions), [events: state](/node/events-state.md#conditions), [poll state](/node/poll-state.md#conditions)) can cast the value being tested before it is checked. Choose **Add cast** in the condition's three-dot (⋮) menu.

Previously, casting to a Home Assistant State Boolean converted the entity state of `"on"` to `true` and `"off"` to `false`, allowing condition checks against boolean values. In conditions, compare the state to the string values `"on"` or `"off"`, or use `is true` to check it against the server's [State Boolean](/node/config-server.md#state-boolean) values. `is false` passes for any other value, `unavailable` included.
