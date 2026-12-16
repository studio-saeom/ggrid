/** Publish the MIT grid without the other workspace modules. */
import { transform } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = resolve(root, 'packages/grid/dist');
const downloads = resolve(root, 'downloads');
const read = name => readFileSync(resolve(dist, name), 'utf8');
const license = readFileSync(resolve(root, 'LICENSE'), 'utf8').trim();
const banner = '/*!\n' + license + '\n*/\n';
const stripSourceMap = code => code.replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n');
const js = stripSourceMap(read('ggrid.umd.js'));
const { code: css } = await transform(read('style.css'), { loader: 'css', minify: true });

const injectStyles = [
  '(function () {',
  '  if (typeof document === "undefined" || document.querySelector("style[data-ggrid]")) return;',
  '  var style = document.createElement("style");',
  '  style.setAttribute("data-ggrid", "");',
  '  var script = document.currentScript;',
  '  if (script && script.nonce) style.nonce = script.nonce;',
  '  style.textContent = ' + JSON.stringify(css.trim()) + ';',
  '  document.head.appendChild(style);',
  '})();',
  '',
].join('\n');

mkdirSync(downloads, { recursive: true });
const standalone = banner + js + injectStyles;
writeFileSync(resolve(downloads, 'ggrid.js'), standalone);
writeFileSync(resolve(downloads, 'ggrid.umd.js'), banner + js);
writeFileSync(resolve(downloads, 'style.css'), banner + css);
const csv = readFileSync(resolve(root, 'packages/plugins/csv/dist/csv.umd.js'), 'utf8');
writeFileSync(resolve(downloads, 'csv.umd.js'), banner + stripSourceMap(csv));
