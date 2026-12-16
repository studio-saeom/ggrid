import { packages, globalShim } from './packages.mjs';
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const tsc = resolve(root, 'node_modules/typescript/bin/tsc');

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
