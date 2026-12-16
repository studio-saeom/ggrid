import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const tsc = resolve(root, 'node_modules/typescript/bin/tsc');
const packages = [
  { name: '@ggrid/core', dir: 'packages/core', umd: 'ggridCore' },
  { name: '@ggrid/grid', dir: 'packages/grid', umd: 'ggrid', css: true, bundleCore: true },
  { name: '@ggrid/react', dir: 'packages/react', external: ['react', 'react-dom'] },
  { name: '@ggrid/vue', dir: 'packages/vue', external: ['vue'] },
  { name: '@ggrid/svelte', dir: 'packages/svelte', external: ['svelte'] },
  { name: '@ggrid/plugin-csv', dir: 'packages/plugins/csv', umd: 'ggridCsv' },
  { name: '@ggrid/plugin-row-group', dir: 'packages/plugins/row-group', umd: 'ggridRowGroup' },
  { name: '@ggrid/plugin-status-bar', dir: 'packages/plugins/status-bar', umd: 'ggridStatusBar' },
  { name: '@ggrid/plugin-pagination', dir: 'packages/plugins/pagination', umd: 'ggridPagination' },
  { name: '@ggrid/plugin-tree', dir: 'packages/plugins/tree', umd: 'ggridTree' },
  { name: '@ggrid/plugin-server', dir: 'packages/plugins/server', umd: 'ggridServer' },
  { name: '@ggrid/plugin-summary', dir: 'packages/plugins/summary', umd: 'ggridSummary' },
  { name: '@ggrid/plugin-filter-row', dir: 'packages/plugins/filter-row', umd: 'ggridFilterRow' },
  { name: '@ggrid/plugin-edit-state', dir: 'packages/plugins/edit-state', umd: 'ggridEditState' },
  { name: '@ggrid/plugin-print', dir: 'packages/plugins/print', umd: 'ggridPrint' },
  { name: '@ggrid/headless', dir: 'packages/headless', umd: 'ggheadless', file: 'headless' },
];

// Browser plugins share the grid instance loaded by the host page.
function globalShim() {
  return {
    name: 'ggrid-global',
    setup(b) {
      b.onResolve({ filter: /^@ggrid\/(core|grid)$/ }, (a) => ({ path: a.path, namespace: 'gg-global' }));
      b.onLoad({ filter: /.*/, namespace: 'gg-global' }, () => ({
        contents: 'module.exports = (typeof window !== "undefined" && window.ggrid) || (typeof globalThis !== "undefined" && globalThis.ggrid) || {};',
        loader: 'js',
      }));
    },
  };
}

// Build the engine first so dependent packages see its declarations.
for (const pkg of packages) {
  const dir = resolve(root, pkg.dir);
  const out = resolve(dir, 'dist');
  const manifest = JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8'));
  if (manifest.name !== pkg.name || manifest.license !== 'MIT') {
    throw new Error('Unexpected package metadata in ' + pkg.dir);
  }
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const common = {
    entryPoints: [resolve(dir, 'src/index.ts')],
    bundle: true, target: 'es2020', sourcemap: true,
  };
  const external = ['@ggrid/core', '@ggrid/grid', ...(pkg.external ?? [])];
  await build({ ...common, format: 'esm', outfile: resolve(out, 'index.js'), external });
  await build({ ...common, format: 'cjs', outfile: resolve(out, 'index.cjs'), external });
  if (pkg.umd) {
    const file = pkg.file ?? (pkg.bundleCore ? 'ggrid' : pkg.name.replace(/^@ggrid\/(plugin-)?/, ''));
    await build({
      ...common, format: 'iife', globalName: pkg.umd, minify: true,
      outfile: resolve(out, file + '.umd.js'),
      plugins: pkg.bundleCore || pkg.name === '@ggrid/core' ? [] : [globalShim()],
    });
  }
  if (pkg.css) {
    const css = ['style.css', 'themes.css'].map(name => readFileSync(resolve(dir, 'src', name), 'utf8'));
    writeFileSync(resolve(out, 'style.css'), css.join('\n'));
  }
  execFileSync(process.execPath, [tsc, '-p', dir, '--emitDeclarationOnly', '--declaration', '--outDir', out], {
    cwd: root, stdio: 'inherit',
  });
  console.log('Built', pkg.name);
}
