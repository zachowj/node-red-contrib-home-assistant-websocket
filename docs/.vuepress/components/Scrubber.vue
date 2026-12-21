<template>
    <div>
        <p>
            <label>
                <input type="checkbox" v-model="upgrade" /> Upgrade to current
                schema
            </label>
        </p>
        <p>
            <label>
                <input type="checkbox" v-model="removeData" /> Remove server and
                location data (for sharing)
            </label>
        </p>
        <p v-if="removeData" class="suboption">
            <label>
                <input type="checkbox" v-model="replaceServerId" /> Replace Home
                Assistant server id
            </label>
            <span v-if="replaceServerId">
                with
                <input
                    type="text"
                    v-model="serverId"
                    placeholder="xxxxxxxx.xxxxx"
                />
            </span>
        </p>
        <p v-if="upgrade && removeData" class="notice">
            Upgrading your own flow? Untick 'Remove server and location data' to
            keep your server and location settings.
        </p>

        <textarea
            v-model="before"
            placeholder="paste exported Node-RED flow here"
        ></textarea>

        <button v-on:click="run">Run</button>
        <transition name="fade">
            <span v-if="showError" class="popup error">{{ error }}</span>
        </transition>

        <textarea v-model="after" ref="copyme"></textarea>

        <button v-on:click="copy">Copy to Clipboard</button>
        <transition name="fade">
            <span v-if="showCopied" class="popup copied">Copied</span>
        </transition>

        <div v-if="report">
            <h3>Upgrade summary</h3>
            <p>
                Before importing, update
                node-red-contrib-home-assistant-websocket to version
                {{ version }} or later.
            </p>
            <p v-if="report.some((entry) => entry.kind === 'converted')">
                Nodes were converted and have new ids. Paste the whole tab, or
                reconnect the wires into them from nodes you didn't paste.
            </p>
            <ul>
                <li v-for="{ kind, count } in counts" :key="kind">
                    {{ kind }}: {{ count }}
                </li>
            </ul>
            <table v-if="report.length">
                <thead>
                    <tr>
                        <th>Result</th>
                        <th>Node id</th>
                        <th>Name</th>
                        <th>From</th>
                        <th>To</th>
                        <th>Warning</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="entry in report" :key="entry.kind + entry.id">
                        <td>{{ entry.kind }}</td>
                        <td>{{ entry.id }}</td>
                        <td>{{ entry.name }}</td>
                        <td>{{ entry.type?.from ?? entry.version?.from }}</td>
                        <td>{{ entry.type?.to ?? entry.version?.to }}</td>
                        <td>{{ warnings[entry.warning] ?? entry.error }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
</template>

<script>
import { NodeType, reportKinds, upgradeFlow } from '@ha-websocket/migrations';

import { version } from '../../../package.json';

const haNodes = Object.values(NodeType);

const warnings = {
    'newer-release': 'From a newer release, left unchanged',
    'shared-entity':
        'Inside a subflow: Home Assistant gets a new entity, shared by all instances of the subflow',
    'maybe-shared-entity':
        'Its tab or subflow was not pasted. If it is inside a subflow, Home Assistant gets a new entity, shared by all instances',
};

export default {
    data: function () {
        return {
            after: '',
            before: '',
            replaceServerId: '',
            serverId: '',
            upgrade: true,
            removeData: true,
            report: null,
            version,
            warnings,
            error: '',
            showCopied: false,
            showError: false,
        };
    },
    computed: {
        counts() {
            return reportKinds.map((kind) => ({
                kind,
                count: this.report.filter((entry) => entry.kind === kind)
                    .length,
            }));
        },
    },
    methods: {
        fail(message) {
            this.error = message;
            this.after = '';
            this.showError = true;
            setTimeout(() => {
                this.showError = false;
            }, 1500);
        },
        run: function () {
            this.report = null;
            let json;
            try {
                json = JSON.parse(this.before);
            } catch (e) {
                this.fail('Invalid JSON');
                return;
            }
            this.showError = false;
            // Upgrade first, so that added nodes are scrubbed too
            if (this.upgrade) {
                const result = upgradeFlow(json);
                if (result.error) {
                    this.fail('Invalid flow');
                    return;
                }
                json = result.flow;
                this.report = result.report;
            }
            // A single node can be pasted too
            const isFlow = Array.isArray(json);
            const nodes = isFlow ? json : [json];
            let i = this.removeData ? nodes.length : 0;
            while (i--) {
                const type = nodes[i].type;
                if (type === 'server') {
                    nodes.splice(i, 1);
                    continue;
                }
                if (haNodes.includes(type)) {
                    nodes[i]['server'] = this.replaceServerId
                        ? this.serverId
                        : '';
                }

                ['lat', 'lon', 'latitude', 'longitude'].forEach((ele) => {
                    if (nodes[i][ele]) nodes[i][ele] = '';
                });
            }
            // Nothing is left of a single server node
            this.after = JSON.stringify(isFlow ? nodes : (nodes[0] ?? []));
        },
        copy: function () {
            const copyText = this.$refs.copyme;

            copyText.select();
            document.execCommand('copy');
            this.showCopied = true;
            setTimeout(() => {
                this.showCopied = false;
            }, 1500);
        },
    },
    mounted() {
        if (localStorage.serverId) {
            this.serverId = localStorage.serverId;
        }
    },
    watch: {
        serverId(newId) {
            localStorage.serverId = newId;
        },
    },
};
</script>

<style scoped lang="scss">
$accentColor: var(--vp-c-accent);

textarea,
input[type='text'] {
    box-sizing: border-box;
    border: 2px solid $accentColor;
    border-radius: 4px;
    padding: 6px 8px;
}

textarea {
    width: 100%;
    height: 10em;
}

button {
    font-family:
        -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu,
        Cantarell, 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
    font-size: 16px !important;
    border-radius: 4px;
    vertical-align: middle;
    line-height: 20px;
    box-sizing: border-box;
    border: 1px solid #ccc;
    text-align: center;
    cursor: pointer;
    padding: 6px 14px;
    border-color: $accentColor;
    color: #fff;
    background: $accentColor;
    margin: 12px 0;
}

button:hover {
    background-color: var(--vp-c-accent-hover);
}

.suboption {
    margin-left: 1.5em;
}

.notice {
    font-weight: 600;
}

.fade-leave-active {
    transition: opacity 0.7s;
}

.fade-leave-to {
    opacity: 0;
}

span.error,
span.copied {
    font-weight: 600;
    display: inline-block;
    font-size: 14px;
    height: 18px;
    line-height: 18px;
    border-radius: 3px;
    padding: 6px;
    color: #fff;
}
.error {
    background-color: var(--c-danger);
}

.copied {
    background-color: var(--c-warning);
}

.popup {
    margin-left: 10px;
}
</style>
