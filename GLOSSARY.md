# Home Assistant WebSocket nodes for Node-RED

Node-RED nodes that react to and act on a Home Assistant instance. These terms describe what the nodes do, as their users see it.

## Conditions

**Condition**:
A test that passes or fails for an event, or for one entity of a get entities search: a leaf that applies an operator to one property of an entity, or a JSONata expression. Get entities also has leaves on a property of the device, area, floor or labels of the entity being tested. A disabled condition is skipped as if it weren't there. A condition whose entity or property is missing fails.
_Avoid_: constraint, comparator, if-state

**Condition group**:
A condition made of other conditions, combined by `and` (all pass), `or` (any passes) or `not` (none pass). A node's conditions always start from one root group. A group with no enabled conditions is skipped, and a skipped root group passes.
_Avoid_: logical condition, condition block

**Operator**:
The comparison a condition applies between an actual value and its values, such as `is`, `gt`, `in` or `regex`.
_Avoid_: logic, comparator type, comparison

**Triggering entity**:
The entity whose state change started the current event. A condition can test its current or its previous state. On wait until it is the watched entity being checked, which hasn't changed when the current state is checked, and only its current state can be tested.
_Avoid_: this entity, trigger entity

**Entity being tested**:
The entity a get entities search is testing its conditions against, one at a time. A condition can test its current state. It is stored as a **Triggering entity** condition, but no change of it started the event.
_Avoid_: candidate entity, triggering entity (for get entities)

**Cast**:
The type a condition converts its actual value to before comparing: string, number, boolean or HA boolean. Each condition has its own.
_Avoid_: state type

**Pass output / Fail output**:
The two outputs of a node with conditions: an event goes to the pass output when the root condition group passes, and to the fail output when it fails.
_Avoid_: if-state true/false output, allowed/blocked

**Node entity**:
The one entity a node is set to read, such as a current state or poll state node's. A condition can test its current state. It is not a **Triggering entity**: its state change need not have started the event.
_Avoid_: this entity, subject entity, triggering entity (for these nodes)

**For** (current state):
How long ago the node entity's state must have last changed for a message to pass, on top of the conditions passing. It only applies when a condition tests the node entity's state for something other than an order (`<`, `>`, `between`). It never waits, says nothing about how long the conditions have passed, and isn't restarted by changes of attributes, other entities, context or the message.
_Avoid_: timer, delay, duration

**For** (events: state):
A timer for how long the conditions must have passed for changes of the triggering entity, attributes included, before a message is sent. They are checked again when it ends. Without enabled conditions, it is how long the state must not have changed. A node with **Use pre-1.0 For**, until 2.0, instead times it from a change of state and doesn't check again.
_Avoid_: delay, duration

**HA boolean**:
A state that counts as "true" because it is in the server's configured list (by default `y`, `yes`, `true`, `on`, `home`, `open`).
_Avoid_: habool

**Legacy node**:
A node that is feature complete and gets bug fixes only, because a newer node covers what it does. It stays available and won't be removed.
_Avoid_: deprecated, obsolete

**Retired node**:
A node type that no longer does anything: a stub that only reports an error, still registered so that a leftover one does not stop every flow. A flow upgrade converts it to a current node.
_Avoid_: legacy node, deprecated, removed node

## Entities

**Value entity**:
An entity node with Get, Set and Listen modes: Get outputs the entity's last value, Set gives it a new one, Listen outputs each change. A value is a state, optionally with attributes. Which nodes are value entities can grow; the term is the three modes, not a list. One value entity module owns the modes, and each node family plugs in its own Set.
_Avoid_: input entity (that is the Home Assistant side that holds the value), settable entity

**Exposed node**:
A node with its own switch entity in Home Assistant. Turning the switch off disables the node, and Home Assistant can trigger the node to send a message out of chosen outputs.
_Avoid_: expose-as node, exposed entity (that is the switch)

**Watched entities**:
The entities whose state changes a node reacts to, named by any mix of entity IDs, substrings and regexes. An entity that appears later and matches is watched too.
_Avoid_: entity selector (that is Home Assistant's form field), entity filter, target

## Issues

**Issue**:
A problem found in a node's config, such as an entity that Home Assistant doesn't have. A node can have several.
_Avoid_: warning, error

**Reference**:
Something in Home Assistant that a node's config names: an entity, device, area, floor, label, action or tag. A reference to something Home Assistant doesn't have is an **Issue**. A **Dynamic target** names nothing until the node runs, so it is not one.
_Avoid_: dependency, target (that is what an action acts on)

**Hidden issue**:
A node's issues of one type, current and future, that are left out of the issue count until they are shown again. Hiding applies to a node and an issue type, not to one issue, and not to the node's upgrade notices.
_Avoid_: hidden node, ignored issue

**Upgrade notice**:
A per-node entry saying that a release changed something the node relies on: it may behave differently after its flow upgrade, or it has received an old message input. The user can dismiss it on its own, apart from the node's issues.
_Avoid_: tag (clashes with Home Assistant tags), warning

## Upgrading flows

**Migration**:
One versioned step that brings a single node's stored config from one schema version to the next. A node's migrations run in order until it reaches its current version.
_Avoid_: schema update, upgrade (for a single step)

**Conversion**:
An upgrade that a migration can't express because it changes more than one node's config: replacing a node with a different node type, or adding a new node (such as an entity config) beside it.
_Avoid_: transform, entity migration

**Flow upgrade**:
Bringing every Home Assistant node in a flow to its current schema by applying all pending migrations and conversions.
_Avoid_: scrub (the Scrubber can run a flow upgrade, but scrubbing is removing server references and location data)

## Actions

**Convert to fields**:
Moving the keys of an action node's data into its **Action fields** so that it sends the same call, done in the editor when the user asks. It is not a **Conversion**, which is part of a **Flow upgrade**.
_Avoid_: conversion (for this)

**Action field**:
One named input of a Home Assistant action, as Home Assistant describes it, such as `brightness_pct` of `light.turn_on`.
_Avoid_: service field, parameter, property

**Data**:
The free-form object an action node sends with its action, on top of its action fields. A key set in data overrides the action field of the same name.
_Avoid_: service data, payload

**Dynamic target**:
A target of an action that is filled in when the node runs: a template or an environment variable. Until then it names no entity, device, area, floor or label. `all` is not one: it names every entity.
_Avoid_: templated target (leaves out environment variables), unknown target

**Fixed value**:
A value typed or picked for a field of an action or of a device action, as opposed to one taken from a message, context, environment or expression.
_Avoid_: static value, literal value
