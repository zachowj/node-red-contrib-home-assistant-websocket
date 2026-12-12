# OutputProperties Component

A Lit web component that provides a dynamic key-value property editor using two TypedInput components side by side.

## Features

- **Dynamic rows**: Add or remove property rows dynamically
- **TypedInput integration**: Each row contains two TypedInput components for flexible type selection
- **Programmatic API**: Get and set values externally via `getValues()` and `setValues()` methods
- **Event emission**: Emits `values-changed` events when values are modified
- **Empty state**: Shows helpful message when no properties are defined

## Usage

### Basic HTML

```html
<output-properties></output-properties>
```

### With Custom Types

```html
<output-properties
  .types=${['str', 'num', 'msg', 'flow', 'global']}
></output-properties>
```

### Programmatic API

```javascript
const component = document.querySelector("output-properties");

// Set values
component.setValues([
  {
    keyType: "msg",
    keyValue: "temperature",
    valueType: "msg",
    valueValue: "payload.temp",
  },
  {
    keyType: "msg",
    keyValue: "humidity",
    valueType: "msg",
    valueValue: "payload.humidity",
  },
]);

// Get values
const values = component.getValues();
console.log(values);
// [
//   { keyType: 'msg', keyValue: 'temperature', valueType: 'msg', valueValue: 'payload.temp' },
//   { keyType: 'msg', keyValue: 'humidity', valueType: 'msg', valueValue: 'payload.humidity' }
// ]
```

### Listen to Changes

```javascript
const component = document.querySelector("output-properties");

component.addEventListener("values-changed", (e) => {
  console.log("Values changed:", e.detail.values);
});
```

## Properties

| Property | Type       | Default                                 | Description                    |
| -------- | ---------- | --------------------------------------- | ------------------------------ |
| `types`  | `string[]` | `['str', 'num', 'bool', 'json', 'msg']` | Available types for TypedInput |

## Methods

| Method        | Parameters                      | Returns                 | Description                  |
| ------------- | ------------------------------- | ----------------------- | ---------------------------- |
| `getValues()` | -                               | `OutputPropertyValue[]` | Gets current property values |
| `setValues()` | `values: OutputPropertyValue[]` | `void`                  | Sets property values         |

## Events

| Event            | Detail                              | Description                    |
| ---------------- | ----------------------------------- | ------------------------------ |
| `values-changed` | `{ values: OutputPropertyValue[] }` | Fired when values are modified |

## Types

### OutputPropertyValue

```typescript
interface OutputPropertyValue {
  keyType: string; // Type of the key input
  keyValue: string; // Value of the key input
  valueType: string; // Type of the value input
  valueValue: string; // Value of the value input
}
```

## Styling

The component uses CSS custom properties for theming:

- `--lumo-font-family`: Font family
- `--lumo-space-m`, `--lumo-space-s`, etc.: Spacing values
- `--lumo-primary-color`: Primary button color
- `--lumo-error-color`: Remove button color
- Various other Lumo design tokens for consistency

## Examples

See the Storybook stories at `src/components/OutputProperties/OutputProperties.stories.ts` for interactive examples.
