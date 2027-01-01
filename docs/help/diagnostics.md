# Diagnostics Information

## Overview

To get the information needed for troubleshooting, open the Home Assistant sidebar in the Node-RED editor and click the diagnostics button, the stethoscope icon at the bottom of the sidebar. It shows your environment data with a button to copy it, ready to paste into a GitHub issue or support forum.

In earlier versions the diagnostics button had a gears icon.

::: tip Note
In versions prior to 0.62.0, the diagnostics flow was available as a separate flow that needed to be imported manually. You can still access and use this flow [here](#for-versions-prior-to-0-62-0).
:::

![Diagnostics Button Location](../images/diagnostics_04.png)

![Diagnostics Dialog](../images/diagnostics_05.png)

## Custom Integration Diagnostics

The Node-RED custom integration has its own diagnostics file, which you download from Home Assistant. Attach it as well if the problem is with entities created by Node-RED. See [how to download it and what it contains](/custom-integration/troubleshooting.md#diagnostics). Requires the custom integration 6.0.0 or newer.

## For Versions Prior to 0.62.0

Before version 0.62.0, the diagnostics flow was a separate tool for collecting runtime and system environment data. It can still be imported into Node-RED to gather essential information for troubleshooting.

### Flow

![Diagnostics Flow](../images/diagnostics_01.png)

You can also import this flow directly from the examples section in Node-RED:

- [How to Import a Flow](https://nodered.org/docs/user-guide/editor/workspace/import-export)

```json
@examples/diagnostic.json
```

### Usage

1. Import the flow into Node-RED.
2. Deploy the flow.
3. Click the `Inject` node to execute the flow.

   ![Debug Window](../images/diagnostics_02.png)

4. Copy the output from the `Debug` tab.

   ![Copy Output](../images/diagnostics_03.png)

5. Paste the copied output into a GitHub issue or support ticket.
