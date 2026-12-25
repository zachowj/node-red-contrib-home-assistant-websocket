// `pnpm check:ha`: bundles the TypeScript check, which imports the node's real
// code, and runs it.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const outfile = path('../node_modules/.cache/check-ha/main.mjs');

await build({
    entryPoints: [path('check-ha/main.ts')],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    loader: { '.py': 'text', '.yaml': 'text' },
});
const { main } = await import(outfile);

try {
    process.exitCode = await main(process.argv.slice(2));
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
