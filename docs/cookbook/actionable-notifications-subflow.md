# Actionable Notifications Subflow

A subflow that sends an [actionable notification](https://companion.home-assistant.io/docs/notifications/actionable-notifications) to Android and iOS phones, then outputs the original message when a button is tapped.

::: tip Questions and Discussion
Post questions and follow the discussion about this recipe [here](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions/311)
:::

![screenshot](./images/actionable-notifications-subflow_01.png)

v3.0.0

@[code](@examples/cookbook/actionable-notifications-subflow/subflow.json)

Version 3.0.0 is a new subflow. Importing it doesn't replace an older copy, so move your settings to the new node and then delete the old one.

## Outputs

| Output | Sends a message when                              |
| ------ | ------------------------------------------------- |
| 1      | The first button is tapped, or any button past 3  |
| 2      | The second button is tapped                       |
| 3      | The third button is tapped                        |
| 4      | The notification is swiped away. **Android only** |

Each message is the one that was sent into the node, without `msg.actionable` (and without `msg.req` and `msg.res` if **Context store** is set), with these added:

| Property        | Description                                                               |
| --------------- | ------------------------------------------------------------------------- |
| `msg.eventData` | The Home Assistant event. Taps also get `actionIndex` and `actionTitle`   |
| `msg.reply`     | The typed text, for a button with **Text reply**                          |
| `msg.userData`  | The Home Assistant user, with **Populate User Information** (needs admin) |

## Options

Options marked (Android) or (iOS) do nothing on the other platform.

| Option                    | Description                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HA config                 | Home Assistant configuration node                                                                                                                                  |
| Notify services           | Comma separated, e.g. `mobile_app_phone, mobile_app_tablet`. A name Home Assistant rejects is shown in the node's status                                           |
| Title, Subtitle, Message  | [Text of the notification](https://companion.home-assistant.io/docs/notifications/notifications-basic). Message is required                                        |
| Action Title              | [Button text](https://companion.home-assistant.io/docs/notifications/actionable-notifications). Android shows up to 3 buttons                                      |
| Action URI                | Opens a dashboard path or URL on the phone. Nothing is sent back to Node-RED                                                                                       |
| Action Text reply         | The button asks for text, returned in `msg.reply`                                                                                                                  |
| Tag                       | [Replaces](https://companion.home-assistant.io/docs/notifications/notifications-basic#replacing) the notification with the same tag. Blank gives each node its own |
| Group                     | [Groups notifications](https://companion.home-assistant.io/docs/notifications/notifications-basic#grouping)                                                        |
| Tap URL                   | Opened when the notification itself is tapped                                                                                                                      |
| Image                     | [Image to attach](https://companion.home-assistant.io/docs/notifications/notification-attachments), e.g. `/api/camera_proxy/camera.front_door`                     |
| Icon URL                  | Image shown as the notification's icon                                                                                                                             |
| Notification icon         | [MDI icon](https://companion.home-assistant.io/docs/notifications/notifications-basic#notification-icon), e.g. `mdi:door`                                          |
| Color                     | [Color name or hex code](https://companion.home-assistant.io/docs/notifications/notifications-basic#notification-color)                                            |
| Critical                  | [Makes a sound even when the phone is silenced](https://companion.home-assistant.io/docs/notifications/critical-notifications). Android uses the alarm stream      |
| Sticky (Android)          | Keep the notification after it is tapped                                                                                                                           |
| Persistent (Android)      | The notification can't be swiped away                                                                                                                              |
| Alert once (Android)      | No sound or vibration when a notification is replaced                                                                                                              |
| Timeout (Android)         | Seconds until the notification is removed                                                                                                                          |
| Channel (Android)         | [Notification channel](https://companion.home-assistant.io/docs/notifications/notifications-basic#notification-channels)                                           |
| Importance (Android)      | [Importance of the channel](https://companion.home-assistant.io/docs/notifications/notifications-basic#notification-channel-importance)                            |
| Sound (iOS)               | [Sound file name](https://companion.home-assistant.io/docs/notifications/notification-sounds), `default` or `none`                                                 |
| Interruption level (iOS)  | [How much the notification interrupts](https://companion.home-assistant.io/docs/notifications/notifications-basic#interruption-level)                              |
| Badge (iOS)               | Number shown on the app icon                                                                                                                                       |
| Populate User Information | Adds `msg.userData`                                                                                                                                                |
| Context store             | Where sent notifications are remembered. See [Keeping buttons working after a restart](#keeping-buttons-working-after-a-restart)                                   |

## Setting options from a message

`msg.actionable` is merged over the notification built by the node, so it can set or override anything the companion app supports, including options without a field. This goes in a function node before the subflow:

```js
msg.actionable = {
  message: `Washer finishes in ${msg.payload} minutes`,
  data: {
    tag: "washer",
    // Android progress bar
    progress: 70,
    progress_max: 100,
    actions: [
      // keys are added to the node's first button
      { destructive: true, authenticationRequired: true },
      // and to its second
      { icon: "sfsymbols:bell" },
    ],
  },
};

return msg;
```

Entries in `actions` are matched to the node's buttons by position, and use `title` and `uri` to set them. iOS shows about 10 buttons; taps on any past the third come out of output 1, so check `msg.eventData.actionIndex`.

Other things to set this way include [live updates](https://companion.home-assistant.io/docs/notifications/live-activities), [video and audio](https://companion.home-assistant.io/docs/notifications/notification-attachments), [maps and camera streams](https://companion.home-assistant.io/docs/notifications/dynamic-content) and [text to speech](https://companion.home-assistant.io/docs/notifications/notifications-basic#text-to-speech-notifications).

## Clearing notifications

Send a message with `msg.clear_notification` set to any value to clear the node's notifications: those with its own tag or **Tag** option, and the tags of the last 50 it remembers. To clear only one, also set its tag:

```js
msg.clear_notification = true;
msg.actionable = { data: { tag: "washer" } };
```

## Keeping buttons working after a restart

The node remembers its last 50 notifications so it can match a tap to the message that sent it. By default they are kept in memory, so buttons on notifications sent before a restart of Node-RED stop working.

To keep them, add a [context store](https://nodered.org/docs/user-guide/context#context-stores) that saves to disk in Node-RED's `settings.js`, restart Node-RED, and enter its name (`persistent` here) in the **Context store** field:

```js
contextStorage: {
    default: { module: 'memory' },
    persistent: { module: 'localfilesystem' },
},
```

If your default store already saves to disk, leave the field blank. A name that doesn't exist falls back to the default store, with only a warning in the Node-RED log. The file store writes every 30 seconds, so a crash can lose the latest notifications.

## Demo flow

![screenshot](./images/actionable-notifications-subflow_02.png)

@[code](@examples/cookbook/actionable-notifications-subflow/demo.json)

## Use Case 1: Get a notification when garage door is left open with ability to ignore the alert for an amount of time

![screenshot](./images/actionable-notifications-subflow_03.png)

@[code](@examples/cookbook/actionable-notifications-subflow/use-case-01.json)

**Required Nodes**

- [time-range-switch](https://flows.nodered.org/node/node-red-contrib-time-range-switch)

## Use Case 2: Ask if vacation mode should be turned on after being away for 24 hours

![screenshot](./images/actionable-notifications-subflow_04.png)

@[code](@examples/cookbook/actionable-notifications-subflow/use-case-02.json)

**Also see:**

- [Cookbook: Vacation Mode](./vacation-mode.md)
