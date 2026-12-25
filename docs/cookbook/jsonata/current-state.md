# Current State

The **Current State** node has several opportunities to use JSONata. This example demonstrates all of these, using a node to fetch the current state of a climate air-conditioning unit.

The default output values for this node include setting _msg.payload_ to the _state_ (which for an A/C unit will be "off", "heat", "cool" or more, depending on the integration) as well as _msg.data_ to the entire _entity data object_. This holds values for the last changed timestamp as well as attributes such as the friendly name and other integration dependent settings.

![screenshot](./images/jsonata_2_1.png)

Here are three examples, showing how to use JSONata to build **output properties**, to test [conditions](../../node/current-state.md#conditions), and to provide **calculated values for UI settings**.

@[code](@examples/cookbook/jsonata-examples/current-state.json)

### Creating _output_ properties

**Example:** Report the difference between room temperature and target temperature for an air-conditioning unit.

In the first example we are looking to retrieve the current state and attributes from an air-conditioning unit, and output a text message describing the difference between current and target temperature. The A/C unit current temperature (read only) and the A/C unit target temperature (can be set with a service call) are located in the entity attributes. These are both numbers, so it is very easy to calculate the difference.

**Note:** The default value _msg.data_ is set only for the output message, and therefore _msg.data.state_ would be used to obtain the entity state in nodes further along the flow, but _$entity().state_ is used to obtain the entity state in JSONata expressions inside the node. When using JSONata to build an output message property, there is no requirement to retain the default output property settings for msg.data unless this is specifically required later in the flow.

```
(
    $att:=$entity().attributes;
    $diff:=$att.temperature-$att.current_temperature;
    ($diff>0 ? "Heating" : "Cooling") & " by " & $abs($diff) & " degrees required"
)
```

### Providing a condition value (JSONata expression as a _value_)

**Example:** Output only where, before 17:00, the A/C unit has been cooling for two hours, or, from 17:00, it is off.

The _Current State_ node has [conditions](../../node/current-state.md#conditions), which direct the message to one of two outputs: **conditions pass** or **conditions fail**. A **Node entity** condition tests a property of the entity the node reads, here its `state`. The value it is compared with can be a JSONata expression. Here the expression returns "cool" before 17:00 and "off" otherwise, and the condition passes when the current state is that value.

![A Node entity condition: state is a JSONata expression, with a For of hours below it](./images/jsonata_value.png)

```
$entities('sensor.time').state < "17:00" ? "cool" : "off"
```

### Generating UI field setting _values_

The Current State node also has a [For](../../node/current-state.md#for) setting, and here JSONata is again being used, to return either `0` when the state is "off" or `2` (hours) when the state is not "off". A For of `0` isn't checked. Together with the condition above, this passes a unit that is off from 17:00, however recently it was turned off, or one that has been in cooling mode for at least two hours before 17:00.

```
$entity().state = "off" ? 0 : 2
```

For checks how long ago the entity's state last changed. It is used here because the condition tests the Node entity's `state` with `is`. See [For](../../node/current-state.md#for) for when it is ignored.

Note that here the use of `$entity().state` returns the current state of the node's entity, and that `$entities('sensor.time').state` returns the state of another specified entity. The [Time & Date Integration](https://www.home-assistant.io/integrations/time_date/) should be added to the configuration file, and then the time sensor will return the current local time. This is useful for local-time condition testing, whereas the time_utc sensor will return UTC-time which is more useful with Home Assistant timestamps.

### JSONata condition (JSONata expression as a _Boolean result_)

**Example:** Report the air-conditioning unit being on outside of office hours.

A **JSONata** condition is an expression of its own, without an operator or a value. It passes only when its result is `true`, and the message is then sent to **conditions pass**. Otherwise it is sent to **conditions fail**.

![A JSONata condition](./images/jsonata_boolean.png)

In this example the JSONata expression is a code block, obtaining the state of the node's entity and, from a separate entity, the local time as in the previous example, but now combining both into one predicate expression. If the local time is outside 09:00 to 17:00 _and_ the state is either heat _or_ cool, then the expression will return `true`.

```
(
    $state:=$entity().state;
    $time:=$entities('sensor.time').state;
    ($time<="09:00" or $time>="17:00") and ($state="heat" or $state="cool")
)
```

A JSONata condition can be extensive, combining entity states or attributes with Boolean logic as required. The same can also be built from several conditions in [groups](../../node/current-state.md#groups). For is ignored when the only conditions are JSONata.

**Also see:**

- [JSONata guide](../../guides/jsonata/)
- [JSONata primer](../../guides/jsonata/jsonata-primer.md)
