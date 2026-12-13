# ha-ws-output-properties

The list of a node's output properties, built on `ha-ws-editable-list`. Each row is a property (what to set) and a value (what to set it to), both typed inputs. Rows are reordered by dragging the handle or with Alt+Up/Down on it.

## Usage

`value` is the array exactly as the node stores it, so the node editor sets it in `oneditprepare` and reads it back in `oneditsave`. It is an array of objects, so don't give the element a `node-input-<key>` id.

```javascript
const el = document.querySelector("ha-ws-output-properties");
el.valueTypes = [
  { value: "triggerId", label: "entity id", hasValue: false },
  "str",
  "num",
];
el.value = node.outputProperties;

// in oneditsave
node.outputProperties = el.value;
```

A node's custom types are full [`TypedInputType`](../NRTypedInput/NRTypedInput.ts) objects: the object's `value` is what a row stores as `valueType`, and `label` is what the user sees. A stored `valueType` that isn't offered is kept and shown as "unavailable".

## Properties

| Property           | Attribute            | Default                                 | Description                |
| ------------------ | -------------------- | --------------------------------------- | -------------------------- |
| `value`            |                      | `[]`                                    | `OutputProperty[]`         |
| `propertyTypes`    |                      | `['msg', 'flow', 'global']`             | Types of the property side |
| `valueTypes`       |                      | `['str', 'num', 'bool', 'json', 'msg']` | Types of the value side    |
| `defaultValueType` | `default-value-type` | `'str'`                                 | `valueType` of a new row   |
| `showHeader`       |                      | `true`                                  | Show the title             |

## Events

`change` `{ value }`, with the new array, on user input only.

## Types

```typescript
interface OutputProperty {
  property: string;
  propertyType: string;
  value: string;
  valueType: string;
}
```
