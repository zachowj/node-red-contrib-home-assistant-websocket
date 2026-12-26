// `pnpm profile:states`: bundles the TypeScript profiler and runs it.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const outdir = path('../node_modules/.cache/profile-states');

await build({
    // node-red.ts runs in a process of its own
    entryPoints: [
        path('profile-states/main.ts'),
        path('profile-states/node-red.ts'),
    ],
    outdir,
    outExtension: { '.js': '.mjs' },
    bundle: true,
    packages: 'external',
    platform: 'node',
    format: 'esm',
});
const { main } = await import(`${outdir}/main.mjs`);

try {
    await main(process.argv.slice(2), {
        rootDir: path('..'),
        nodeRedScript: `${outdir}/node-red.mjs`,
    });
} catch (error) {
    console.error(error.message);
    // Not exitCode: after a failure, the rest of the load would still be sent
    process.exit(1);
}
