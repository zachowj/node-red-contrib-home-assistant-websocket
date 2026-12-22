<script setup lang="ts">
import { computed } from 'vue';

import { cookbookGroups, nodeGroups } from '../navigation-data';

const props = defineProps<{ section: 'node' | 'cookbook' }>();

const groups = computed(() =>
    (props.section === 'node' ? nodeGroups : cookbookGroups)
        .map((group) => ({
            ...group,
            items: group.items.filter((item) => item.title),
        }))
        .filter((group) => group.items.length),
);

// Directory links (`/cookbook/xfinity/`) are already routes; pages need `.html`.
const href = (link: string) => (link.endsWith('/') ? link : `${link}.html`);
</script>

<template>
    <div class="nav-groups">
        <section v-for="group in groups" :key="group.text">
            <h2 :id="group.text.toLowerCase().replace(/[^a-z0-9]+/g, '-')">
                {{ group.text }}
            </h2>
            <template v-if="section === 'node'">
                <template v-for="entry in group.items" :key="entry.link">
                    <h3>
                        <RouteLink :to="href(entry.link)">{{
                            entry.title
                        }}</RouteLink>
                        <Badge
                            v-if="entry.badge"
                            :text="entry.badge.text"
                            :type="entry.badge.type"
                        />
                    </h3>
                    <p>{{ entry.description }}</p>
                </template>
            </template>
            <ul v-else>
                <li v-for="entry in group.items" :key="entry.link">
                    <RouteLink :to="href(entry.link)">{{
                        entry.title
                    }}</RouteLink>
                </li>
            </ul>
        </section>
    </div>
</template>
