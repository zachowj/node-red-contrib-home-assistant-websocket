// Pure data: imported by the sidebar config, the build check and the NavGroups component.
export interface NavLink {
    link: string;
    /** Sidebar label; defaults to the page title. */
    text?: string;
    /** Title shown on the section index page. Pages without one are left off it. */
    title?: string;
    /** Blurb shown under the title on the section index page. */
    description?: string;
    badge?: { text: string; type: 'tip' | 'warning' | 'danger' };
}
export interface NavGroup {
    text: string;
    items: NavLink[];
}

/** Every node page belongs to exactly one group. Drives the sidebar and node/index.md. */
export const nodeGroups: NavGroup[] = [
    {
        text: 'Triggers & Events',
        items: [
            {
                link: '/node/events-all',
                title: 'Events: all',
                description:
                    'This node listens for all types of events from Home Assistant, with the ability to filter by event type. It’s a powerful tool for triggering automations based on specific events occurring within Home Assistant, such as state changes, sensor readings, or user interactions.',
            },
            {
                link: '/node/events-state',
                title: 'Events: state',
                description:
                    "The Events: State node listens for state changes of entities within Home Assistant. It triggers a flow in Node-RED whenever an entity's state changes, allowing you to automate responses to various conditions, like turning on lights when motion is detected or sending a notification when a door is opened.",
            },
            {
                link: '/node/events-calendar',
                title: 'Calendar',
                description:
                    "The Calendar node listens for events from Home Assistant's calendar integration. It triggers a flow in Node-RED when a calendar event starts or ends, allowing you to automate actions based on your calendar schedule.",
            },
            {
                link: '/node/trigger-state',
                title: 'Trigger: state',
                description:
                    'The Trigger: State node functions similarly to the State Changed Node but provides advanced functionality for common automation use cases. This node allows for more complex conditions and actions based on entity state changes, making it a powerful tool for creating detailed and nuanced automations.',
                badge: { text: 'Legacy', type: 'warning' },
            },
            {
                link: '/node/poll-state',
                title: 'Poll State',
                description:
                    'The Poll State node outputs the state of an entity at regular intervals. It can also be configured to trigger at startup and whenever the entity changes state, if desired. This node is useful for regularly checking the status of an entity, ensuring your automations stay up to date with the latest information.',
            },
            {
                link: '/node/device',
                title: 'Device',
                description:
                    'The Device node enables you to create device automations and call device actions within Home Assistant. This node interacts with devices connected to your Home Assistant instance, allowing you to perform tasks such as turning devices on or off, changing settings, or triggering specific device-related actions.',
            },
            {
                link: '/node/sentence',
                title: 'Sentence',
                description:
                    'The Sentence node triggers when the Home Assistant Assist feature matches a sentence from a voice assistant using the default conversation agent. This node is used for voice control integrations, allowing specific voice commands to trigger automations within Node-RED.',
            },
            {
                link: '/node/tag',
                title: 'Tag',
                description:
                    'The Tag node outputs data when Home Assistant receives a tag scanned event for a configured tag ID. This node is useful for creating automations based on NFC tags or other scannable identifiers, allowing specific actions to be triggered when a tag is scanned.',
            },
            {
                link: '/node/time',
                title: 'Time',
                description:
                    'The Time node can be scheduled to trigger at a specific future date and time, based on a Home Assistant entity. This node is useful for creating time-based automations, such as triggering a notification or alarm at a specific hour.',
            },
            {
                link: '/node/webhook',
                title: 'Webhook',
                description:
                    'The Webhook node outputs data received from a created webhook in Home Assistant. Webhooks are a way to receive data or trigger automations from external sources, and this node allows you to integrate those triggers into your Node-RED flows.',
            },
            {
                link: '/node/zone',
                title: 'Zone',
                description:
                    'The Zone node outputs data when a configured entity enters or leaves one of the defined zones in Home Assistant. Zones are geographical areas you define in Home Assistant, and this node can trigger automations based on whether entities (like phones or trackers) enter or exit these zones.',
            },
        ],
    },
    {
        text: 'Read',
        items: [
            {
                link: '/node/current-state',
                title: 'Current State',
                description:
                    'This node is used to fetch the last known state of any entity within Home Assistant when it receives an input. It’s useful for making decisions based on the current status of entities, such as checking if a light is already on before turning it off, or determining the temperature reading before adjusting the thermostat.',
            },
            {
                link: '/node/get-entities',
                title: 'Get Entities',
                description:
                    'The Get Entities node retrieves entities based on specific search criteria, with three different output options. This node is useful for filtering and finding entities that match certain conditions, such as all lights that are currently on, or sensors reporting a specific range of values.',
            },
            {
                link: '/node/get-history',
                title: 'Get History',
                description:
                    'The Get History node fetches the history of Home Assistant entities based on input criteria. This can be used to analyze past states or events, such as tracking temperature changes over time or reviewing when a door was last opened. It’s useful for creating more complex automations based on historical data.',
            },
            {
                link: '/node/render-template',
                title: 'Render Template',
                description:
                    'The Render Template node allows you to render templates based on input data. Templates in Home Assistant are powerful tools for dynamically generating text or values based on the state of entities or other variables. This node sends the template to Home Assistant for rendering and outputs the result.',
            },
        ],
    },
    {
        text: 'Act',
        items: [
            {
                link: '/node/action',
                title: 'Action',
                description:
                    'This node allows you to send a request to Home Assistant to perform specific actions. These actions could include tasks such as turning on a light (`light.turn_on`), selecting an option from a dropdown menu (`input_select.select_option`), or any other service call supported by Home Assistant. It serves as a bridge between Node-RED and Home Assistant, enabling automation flows to directly control devices or entities in your smart home setup.',
            },
            {
                link: '/node/fire-event',
                title: 'Fire Event',
                description:
                    'The Fire Event node allows you to fire an event on the Home Assistant event bus. This can be used to trigger automations or notify other parts of the system about specific occurrences. It’s a way to programmatically generate events that other nodes or systems can listen to and react upon.',
            },
            {
                link: '/node/api',
                title: 'API',
                description:
                    "The API node provides access to all points of the Home Assistant WebSocket and HTTP API. This enables you to interact programmatically with Home Assistant, sending and receiving data through these protocols. It’s a powerful tool for integrating third-party systems, custom automations, or advanced control within Node-RED, offering full access to Home Assistant's core functionalities.",
            },
        ],
    },
    {
        text: 'Flow Control',
        items: [
            {
                link: '/node/wait-until',
                title: 'Wait Until',
                description:
                    'The Wait Until node waits for a specific condition to be met or for a timeout to occur before passing on the last received message. This node is useful for pausing the flow of automation until certain criteria are met, such as waiting for a door to close before turning off the lights.',
            },
        ],
    },
    {
        text: 'Entity Nodes',
        items: [
            {
                link: '/node/binary-sensor',
                title: 'Binary Sensor',
                description:
                    'This node allows you to create a binary sensor entity within Home Assistant that can be controlled directly from Node-RED. A binary sensor is a type of entity that has only two possible states: typically "on" or "off". It can represent various real-world conditions, such as whether a door is open or closed, or if motion is detected.',
            },
            {
                link: '/node/button',
                title: 'Button',
                description:
                    'The Button node creates a button entity within Home Assistant that, when pressed, triggers a flow in Node-RED. This is useful for manual triggers within automations, allowing users to start an automation sequence directly from the Home Assistant interface with a simple click.',
            },
            { link: '/node/entity' },
            {
                link: '/node/number',
                title: 'Number',
                description:
                    'The Number node creates a number entity in Home Assistant that can be manipulated from within Node-RED. This entity type is typically used to represent numeric values that can be adjusted, such as a thermostat setting or a brightness level for lights.',
            },
            {
                link: '/node/select',
                title: 'Select',
                description:
                    'The Select node creates a select entity in Home Assistant that can be manipulated from Node-RED. This type of entity typically represents a dropdown menu or a list of options from which the user can choose, and it can be used to control or adjust settings within your automations.',
            },
            {
                link: '/node/sensor',
                title: 'Sensor',
                description:
                    'The Sensor node creates a sensor entity within Home Assistant that is controlled from Node-RED. Sensors are entities that report data from various sources, such as temperature, humidity, or motion detection. This node allows you to create and manage such sensors directly from your Node-RED flows.',
            },
            {
                link: '/node/switch',
                title: 'Switch',
                description:
                    'The Switch node creates a switch entity within Home Assistant that can be controlled from Node-RED. This node also allows a flow to be started from a service call, making it a versatile tool for both controlling devices and triggering automations.',
            },
            {
                link: '/node/text',
                title: 'Text',
                description:
                    'The Text node creates a text entity within Home Assistant that can be manipulated from Node-RED. Text entities are used to store and display text values, and this node allows you to dynamically update and control these values within your automations.',
            },
            {
                link: '/node/time-entity',
                text: 'Time',
                title: 'Time Entity',
                description:
                    'The Time Entity node creates a time entity within Home Assistant that can be controlled from Node-RED. This entity type is used to represent time values, such as a specific time of day or a duration, and can be used to trigger automations based on time-related conditions.',
            },
            {
                link: '/node/update-config',
                title: 'Update Config',
                description:
                    'The Update Config node allows you to update the configuration of entities within Home Assistant. This node is used for dynamically adjusting the settings of entities, ensuring they stay in sync with your automation requirements.',
            },
        ],
    },
    {
        text: 'Config Nodes',
        items: [
            {
                link: '/node/config-server',
                title: 'Server Config',
                description:
                    'The Server Config node is used for configuring the connection to Home Assistant. This node manages the details of how Node-RED communicates with your Home Assistant instance, including server URL, authentication, and other connection settings.',
            },
            {
                link: '/node/device-config',
                title: 'Device Config',
                description:
                    'The Device Config node is used for configuring devices that have been added to Home Assistant. It allows you to set up and manage device-specific settings and options within Node-RED, ensuring that your automations can correctly interact with your devices.',
            },
            {
                link: '/node/entity-config',
                title: 'Entity Config',
                description:
                    'The Entity Config node provides configuration options for the different entity type nodes within Node-RED. It’s used to set up and manage the properties and settings for entities, ensuring they behave as expected within your automations and Home Assistant environment.',
            },
        ],
    },
];

/** Drives the sidebar and cookbook/index.md. */
export const cookbookGroups: NavGroup[] = [
    {
        text: 'Lighting & Scheduling',
        items: [
            {
                link: '/cookbook/motion-triggered-light',
                title: 'Motion Triggered Light',
            },
            {
                link: '/cookbook/sun-events',
                title: 'Turn Light On/Off with Sunset/Sunrise',
            },
            { link: '/cookbook/vacation-mode', title: 'Vacation Mode' },
            {
                link: '/cookbook/holiday-lights-scheduler-and-demo-mode-for-wled',
                title: 'Holiday lights scheduler and demo mode for WLED',
            },
        ],
    },
    {
        text: 'State & History',
        items: [
            {
                link: '/cookbook/saving-and-restoring-states',
                title: 'Saving and Restoring States',
            },
            {
                link: '/cookbook/check-if-an-entity-was-turned-on-in-the-last-24-hours',
                title: 'Check if an entity was a certain state in the last 24 hours',
            },
            {
                link: '/cookbook/starting-flow-after-home-assistant-restart',
                title: 'Starting flow after Home Assistant restart',
            },
            {
                link: '/cookbook/using-date-and-time-entities-to-trigger-flows',
                title: 'Using date and time entities to trigger flows',
            },
            {
                link: '/cookbook/expiration-date-monitor',
                title: 'Expiration Date Monitor',
            },
        ],
    },
    {
        text: 'Targeting Entities',
        items: [
            {
                link: '/cookbook/get-state_changed-events-based-on-area',
                title: 'Get state_changed Events Based on Area',
            },
            { link: '/cookbook/events-by-label', title: 'Events by Label' },
        ],
    },
    {
        text: 'Notifications & Media',
        items: [
            {
                link: '/cookbook/actionable-notifications-subflow',
                title: 'Actionable Notifications Subflow',
            },
            {
                link: '/cookbook/play-jellyfin-show-using-sentence-node',
                title: 'Play Jellyfin Show using the Sentence Node',
            },
            { link: '/cookbook/xfinity/', title: 'Xfinity Usage' },
        ],
    },
    {
        text: 'JSONata Examples',
        items: [
            { link: '/cookbook/jsonata/action', title: 'Action node' },
            { link: '/cookbook/jsonata/change-node', title: 'Change Node' },
            {
                link: '/cookbook/jsonata/current-state',
                title: 'Current State node',
            },
            {
                link: '/cookbook/jsonata/events-state',
                title: 'Events: state node',
            },
            { link: '/cookbook/jsonata/functions', title: 'Functions' },
            { link: '/cookbook/jsonata/sensor', title: 'Sensor Node' },
            { link: '/cookbook/jsonata/switch-node', title: 'Switch Node' },
            {
                link: '/cookbook/jsonata/trigger-state',
                title: 'Trigger state node',
            },
        ],
    },
];

export const guideGroups: NavGroup[] = [
    {
        text: 'Getting Started',
        items: [{ link: '/getting-started' }, { link: '/first-automation' }],
    },
    {
        text: 'Guides',
        items: [
            { link: '/guides/action' },
            { link: '/guides/conditionals' },
            { link: '/guides/trigger-state-to-events-state' },
            { link: '/guides/mustache-templates' },
            { link: '/guides/jsonata/' },
            { link: '/guides/jsonata/jsonata-primer' },
            { link: '/guides/output-properties' },
        ],
    },
    {
        text: 'Troubleshooting',
        items: [{ link: '/help/diagnostics' }, { link: '/help/issues' }],
    },
    {
        text: 'Upgrading',
        items: [
            { link: '/help/breaking-changes' },
            { link: '/help/migration' },
        ],
    },
    {
        text: 'Contributing',
        items: [
            { link: '/contributing/development' },
            { link: '/contributing/documentation' },
            { link: '/contributing/editor-components' },
            { link: '/contributing/translations' },
        ],
    },
];
