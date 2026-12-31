---
sidebarDepth: 2
---

# Rebuild Trigger: state as Events: state

[Trigger: state](../node/trigger-state.md) is a legacy node: it is feature complete and only gets bug fixes, but it stays available and won't be removed. [Events: state](../node/events-state.md) is the recommended node for listening to state changes. This guide shows how to rebuild a Trigger: state node as an Events: state node.

## Create a copy

Open the Trigger: state node and press **Create Events: state copy**. The dialog has an Events: state node made from the form as it is now, and lists what doesn't carry over from your node. Copy it, then use **Import** in the Node-RED menu.

The Trigger: state node is left as it is. Wires aren't copied, so connect the new node and then delete the old one.

The rest of this guide explains what the copy does, and how to do the same by hand.

## Terms

The two nodes use different words for the same things. This guide uses the Events: state words.

| Trigger: state   | Events: state       |
| ---------------- | ------------------- |
| constraints      | conditions          |
| this entity      | triggering entity   |
| allowed / failed | pass / fail outputs |
| state type       | cast                |

## Rebuild the node

### Entities

Copy the entity, substring and regex lists as they are. Both nodes listen to the same entities.

### Constraints become conditions

Add one condition for each constraint.

- **This entity** with **current state** or **previous state** becomes a `trigger_entity` condition, with state `new` (current) or `old` (previous).
- **Entity ID** becomes an `entity` condition on that entity.
- A **property** becomes a path without the `new_state.` or `old_state.` prefix. A constraint on `new_state.attributes.brightness` becomes `attributes.brightness`.
- Each **comparator** becomes the operator with the same meaning, such as `is`, `gt`, `in` or `regex`. The state type becomes the condition's cast.

### Message shape

Use output properties to keep the message shape:

| Property  | Value        |
| --------- | ------------ |
| `payload` | entity state |
| `data`    | event data   |
| `topic`   | trigger id   |

::: warning Event data is not the same object
Trigger: state sets `msg.data` to the whole event message, so the state change sits under `msg.data.event`. Events: state's event data is the `event` part only. Where a later node reads `msg.data.event.new_state`, read `msg.data.new_state` instead.

The copy keeps the old shape, with a JSONata value for `data`. It has no `origin`, `time_fired` or `context`.
:::

### Keep the same trigger behavior

Trigger: state sends a message for every state event it receives. Events: state has settings that narrow this down. To keep Trigger: state's behavior:

- Turn off **Output only on state change** (`outputOnlyOnStateChange: false`).
- Turn off every **ignore** option (`ignorePrevStateNull`, `ignorePrevStateUnknown`, `ignorePrevStateUnavailable`, `ignoreCurrentStateUnknown` and `ignoreCurrentStateUnavailable`).
- Set **for** to `0`.

You can turn these on later if you want the extra filtering.

### Output on connect and expose as

Both map one to one. Copy **Output on connect** and **Expose as** as they are.

## Gaps and workarounds

### Custom outputs

Events: state has a pass and a fail output, and no custom outputs. Put a switch node after the pass output, with a change node if you need to reshape the message.

### Enable input

Trigger: state can be enabled and disabled with a message. For Events: state, use the **Expose as** switch entity in Home Assistant. Test messages that trigger the node have no equivalent.

### Removed entities

Trigger: state sends nothing when an entity is removed. Events: state sends a message.

### Failed constraints and missing values

Events: state has no `msg.failedComparators`. A condition on a value that doesn't exist fails, where Trigger: state's **is not** and **not in** passed.

### Comparisons

Events: state compares as numbers for **>**, **>=**, **<** and **<=**. It also matches a number against a number written as text. Check a condition that compares with another entity, a context value or JSONata.

### Debug

Trigger: state's debug option has no equivalent.
