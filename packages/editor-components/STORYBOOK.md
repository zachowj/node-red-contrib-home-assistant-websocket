# Node-RED Lit Components - Storybook Development

This project uses Storybook for developing and documenting Lit components for Node-RED.

## Getting Started

### Install Dependencies

```bash
pnpm install
```

### Run Storybook

```bash
pnpm run storybook
```

This will start Storybook on `http://localhost:6006`

### Build Storybook

```bash
pnpm run build-storybook
```

## Project Structure

```
.
├── .storybook/          # Storybook configuration
│   ├── main.ts          # Main Storybook config
│   ├── preview.ts       # Preview settings (themes, backgrounds)
│   └── manager.ts       # Manager UI customization
├── src/
│   ├── components/      # Lit components
│   │   ├── MyComponent.ts
│   │   ├── MyComponent.stories.ts
│   │   ├── NRButton.ts
│   │   └── NRButton.stories.ts
│   └── index.ts
└── package.json
```

## Creating New Components

1. Create a new component file in `src/components/`:

```typescript
import { LitElement, html, css } from "lit";
import { customElement, property } from "lit/decorators.js";

@customElement("my-new-component")
export class MyNewComponent extends LitElement {
  @property({ type: String }) text = "Hello";

  static styles = css`
    :host {
      display: block;
    }
  `;

  render() {
    return html`<div>${this.text}</div>`;
  }
}
```

2. Create a corresponding `.stories.ts` file:

```typescript
import type { Meta, StoryObj } from "@storybook/web-components";
import { html } from "lit";
import "./MyNewComponent";

const meta: Meta = {
  title: "Components/MyNewComponent",
  tags: ["autodocs"],
  render: (args: any) =>
    html`<my-new-component .text=${args.text}></my-new-component>`,
  argTypes: {
    text: { control: "text" },
  },
};

export default meta;
type Story = StoryObj;

export const Default: Story = {
  args: {
    text: "Hello",
  },
};
```

## Node-RED Theming

The Storybook is configured with Node-RED themed backgrounds and colors. You can use:

- **Primary Red**: `#c00000`
- **Background**: `#f6f6f6`
- **Dark Background**: `#1a1a1a`

Access different backgrounds using the background selector in Storybook toolbar.

## Features

- ✅ Lit web components with TypeScript
- ✅ Node-RED themed UI
- ✅ Auto-generated documentation
- ✅ Accessibility testing (a11y addon)
- ✅ Vitest integration for component testing
- ✅ Multiple background themes

## Available Scripts

- `pnpm run storybook` - Start Storybook dev server
- `pnpm run build-storybook` - Build static Storybook
- `pnpm run build` - Build TypeScript components

## Testing

Run component tests with:

```bash
pnpm run test
```

## Learn More

- [Storybook Documentation](https://storybook.js.org/docs)
- [Lit Documentation](https://lit.dev)
- [Node-RED Documentation](https://nodered.org/docs)
