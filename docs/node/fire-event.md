# Fire Event

The Fire Event node allows you to fire an event on the Home Assistant event bus. This can be used to trigger automations or notify other parts of the system about specific occurrences. It’s a way to programmatically generate events that other nodes or systems can listen to and react upon.

Firing events needs a Home Assistant user with administrator access.

## Configuration

### Event <Badge text="required"/>

- Type: `string`
- Accepts [Mustache Templates](/guides/mustache-templates.md)

Event name to fire

### Data

- Type: `JSONata | JSON`
- Accepts [Mustache Templates](/guides/mustache-templates.md) when data type is JSON

JSON object to send as the event data. Home Assistant only accepts an object.

To include values from the flow or global context, use JSONata with `$flowContext()` or `$globalContext()`.

## Inputs

All properties need to be under `msg.payload`. Each one that is set replaces the config value.

Sample input

```json
{
  "event": "garage_door_opened",
  "data": {
    "door": "left"
  }
}
```

### event

- Type: `string`

Event to fire. Mustache templates aren't rendered.

### data

- Type: `Object`

Event data to send. It replaces the configured data and is sent as it is.

### dataType

- Type: `jsonata | json`

How to read the configured data.

## Outputs

The input message is passed on unchanged once Home Assistant has accepted the event.

## References

[Home Assistant Events](https://developers.home-assistant.io/docs/en/dev_101_events.html#firing-events)
