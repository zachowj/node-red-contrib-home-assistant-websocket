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

        <button v-on:click="scrub">Scrub</button>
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
                        <td>{{ entry.from }}</td>
                        <td>{{ entry.to }}</td>
                        <td>{{ entry.warning }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
</template>

<script>
import { NodeType, upgradeFlow } from '@ha-websocket/migrations';

import { version } from '../../../package.json';

const haNodes = Object.values(NodeType);
const kinds = ['migrated', 'converted', 'added', 'skipped', 'failed'];

export default {
    data: function () {
        return {
            after: '',
            before: '',
            replaceServerId: '',
            serverId: '',
            upgrade: false,
            removeData: true,
            report: null,
            version,
            error: '',
            showCopied: false,
            showError: false,
        };
    },
    computed: {
        counts() {
            return kinds.map((kind) => ({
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
        scrub: function (event) {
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
            let i = this.removeData ? json.length : 0;
            while (i--) {
                const type = json[i].type;
                if (type === 'server') {
                    json.splice(i, 1);
                    continue;
                }
                if (haNodes.includes(type)) {
                    json[i]['server'] = this.replaceServerId
                        ? this.serverId
                        : '';
                }

                ['lat', 'lon', 'latitude', 'longitude'].forEach((ele) => {
                    if (json[i][ele]) json[i][ele] = '';
                });
            }
            this.after = JSON.stringify(json);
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

textarea {
    width: 100%;
    height: 10em;
    border-color: $accentColor;
    border-style: solid;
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
