import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { once } from 'node:events';

const dir = fileURLToPath(new URL('../dist/',import.meta.url));
const files = new Map();
for (const file of await readdir(dir,{recursive:true,withFileTypes:true})) {
  if (!file.isFile()) continue;
  const full = join(file.parentPath,file.name);
  const key = '/' + full.slice(dir.length).replaceAll('\\','/').replace(/index\.html$/,'');
  files.set(key, await readFile(full));
}
const pages = Array.from(files.keys()).filter(k=>k.endsWith('/'));
const manifest = JSON.parse(files.get('/llms.json')).pages;
assert.equal(manifest.length,202);
assert.equal(pages.length,14+manifest.length);
const articles = new Set(manifest.map(doc=>new URL(doc.url).pathname));
assert.equal(articles.size,manifest.length);
for (const path of articles) assert.ok(files.has(path));
for (const page of pages) {
  const html = files.get(page).toString().replace(/<pre\b[\s\S]*?<\/pre>/g,'');
  for (const [,href] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (href.startsWith('https:')) continue;
    const url = new URL(href,'http://localhost'+page);
    assert.ok(files.has(url.pathname),page+' missing '+href);
    if (url.hash) assert.ok(files.get(url.pathname).includes('id="'+url.hash.slice(1)+'"'),page+' missing '+href);
  }
}
const types = {'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.json':'application/json','.html':'text/html'};
const server = createServer((req,res) => {
  const url = new URL(req.url,'http://localhost').pathname;
  if (!files.has(url)) return res.writeHead(404).end();
  res.setHeader('Content-Type',(url.endsWith('/')?'text/html':types[extname(url)] || 'text/plain')+'; charset=utf-8');
  res.end(files.get(url));
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:'+server.address().port;
console.log('Verified links on',pages.length,'pages');
try {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      const p = await browser.newPage({viewport:{width:1440,height:900}});
      const errors = [];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('response',r=>{ if(r.status()>=400) errors.push(r.status()+' '+r.url()); });
      p.setDefaultTimeout(9500);
      await p.route('https://grid.saeom.com/cdn/ggrid.js',route=>route.fulfill({contentType:'application/javascript',body:files.get('/cdn/ggrid.js')}));
      for (const page of engine===chromium ? pages : ['/','/en/']) {
        await p.goto(origin+page);
        assert.ok(await p.locator('h1:not([data-demo] *)').count()===1);
        if (articles.has(page)) {
          assert.equal(await p.locator('[data-demo]:not([data-ready="true"])').count(),0,page);
          assert.equal(await p.locator('[data-topic]').count(),101,page);
          assert.equal(await p.locator('article img[src*="/assets/manual/"]').count(),0,page);
          assert.equal(await p.locator('[data-demo] .gg-root:not(.gg-theme-dark)').count(),0,page);
          assert.equal(await p.locator('[data-demo]:empty').count(),0,page);
        }
        const widths=articles.has(page) ? [1280,360] : [1440,1024,820,768,390,320];
        for(const width of engine===chromium ? widths : [1280,390]) {
          await p.setViewportSize({width,height:850});
          const wide = await p.evaluate(() => {
            if (document.documentElement.scrollWidth <= innerWidth+1) return [];
            return ['width '+document.documentElement.scrollWidth, ...[...document.querySelectorAll('header,main,footer,section,.wrap,.workspace,.docs,article,.pair,.app-frame,.codebox,.page h1')]
              .filter(el=>el.getBoundingClientRect().right > innerWidth+1)
              .map(el=>el.className+' '+el.offsetWidth)];
          });
          assert.deepEqual(wide,[],page+' overflow at '+width+' '+wide.join(', '));
        }
      }
      await p.goto(origin+'/');
      const cta = p.locator('.hero .actions .primary');
      assert.ok(await cta.evaluate(el=>el.offsetWidth>=120 && el.offsetHeight<=52));
      await p.locator('.menu').click();
      await p.locator('#links .examples summary').click();
      await p.locator('#links a[href="/demo/"]').click();
      await p.waitForURL(origin+'/demo/');
      await p.setViewportSize({width:1360,height:900});
      await p.locator('#query').fill('Seoul');
      const stock = p.locator('.gg-row[data-idx="0"] [data-col="stock"]');
      const total = p.locator('.gg-totals [data-col="free"]');
      await total.getByText('20',{exact:true}).waitFor();
      await stock.dblclick();
      await p.locator('.gg-editor-input').fill('80');
      await p.locator('.gg-editor-input').press('Enter');
      await total.getByText('52',{exact:true}).waitFor();
      const [download] = await Promise.all([p.waitForEvent('download'),p.locator('#export').click()]);
      const csv = await readFile(await download.path(),'utf8');
      assert.equal(csv.trim().split(/\r?\n/).length,4);
      assert.ok(csv.includes(',80,40,40,'));
      await download.delete();
      await p.locator('#restore').click();
      await stock.getByText('184',{exact:true}).waitFor();
      await p.goto(origin+'/en/playground/');
      await p.locator('#theme').selectOption('excel');
      await p.locator('#sum').uncheck();
      await p.locator('#preview .gg-theme-excel').waitFor();
      assert.equal(await p.locator('#preview .gg-totals').count(),0);
      const source=await p.locator('#html-code').inputValue();
      const [html]=await Promise.all([p.waitForEvent('download'),p.locator('#save').click()]);
      assert.equal(await readFile(await html.path(),'utf8'),source);
      await html.delete();
      await p.setContent(source);
      await p.locator('#grid .gg-theme-excel .gg-row[data-idx="0"]').waitFor();
      await p.goto(origin+'/en/grid/');
      await p.locator('#tutorial .gg-totals').getByText('144',{exact:true}).waitFor();
      await p.goto(origin+'/en/demo/performance/');
      await p.locator('#size').selectOption('1000000');
      await p.locator('#last').click();
      await p.locator('#big [data-idx="999999"]').waitFor();
      assert.ok(await p.locator('#big .gg-row').count()<150);
      await p.locator('#first').click();
      await p.locator('#big [data-idx="0"]').waitFor();
      assert.deepEqual(errors,[]);
      console.log(engine.name(),'passed mobile navigation, edit, totals, CSV, reset, generated HTML and virtual scrolling');
    } finally { await browser.close(); }
  }
} finally { server.close(); }
