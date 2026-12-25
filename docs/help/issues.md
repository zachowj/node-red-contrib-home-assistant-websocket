# Issues Guide

This guide explains specific issues that may appear in the **Issues** tab for various nodes.

---

## State Type Deprecation

The **State Type** option has been removed from the [current state](../node/current-state.md), [events: state](../node/events-state.md) and [poll state](../node/poll-state.md) nodes. Saved flows are upgraded by themselves: where a `number` or `boolean` State Type applied to a check, it becomes the **Cast** of the converted condition. There is nothing to change by hand.

See the upgrade notes for [current state](../node/current-state.md#conditions), [events: state](../node/events-state.md#conditions) and [poll state](../node/poll-state.md#conditions).

---

### Background: What Changed

Previously, the **State Type** setting automatically converted entity states before they were evaluated or output. Now, entity states are always treated as **strings** unless you explicitly convert them, with a condition's **Cast** or in **Output Properties**.

---

### Updating “Output Properties”

You now have full control over how the entity state is cast within **Output Properties**.

The entity state can be explicitly set to one of the following types:

<!-- @include: ../guides/output-properties.md#entity-state -->

---

### Event Nodes

For **event nodes**, data in `msg.data` — including `old_state.state` and `new_state.state` — will **no longer** be converted automatically based on the **State Type** setting.
All state values are now delivered as **strings**, unless you explicitly convert them elsewhere in your flow.

---

::: tip Recommendation

For best results:

- Always treat entity states as **strings** unless your flow explicitly requires numeric or boolean logic.
- Review any custom nodes or function nodes that expect numeric/boolean states.
- Use a condition's **Cast** and the **Output Properties** options for clarity and maintainability.

:::
