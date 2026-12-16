import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepare, manual, titles } from './manual.mjs';
import { guide, reference, download } from './docs.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = resolve(root, 'dist');
const read = file => readFileSync(resolve(root, file), 'utf8');
const { version } = JSON.parse(read('package.json'));
const domain = 'https://grid.saeom.com';
const repo = 'https://github.com/studio-saeom/ggrid';
const esc = str => str.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const copy = (src, dest) => {
  mkdirSync(dirname(resolve(out, dest)), { recursive: true });
  copyFileSync(resolve(root, src), resolve(out, dest));
};
const write = (file, s) => {
  mkdirSync(dirname(resolve(out, file)), { recursive: true });
  writeFileSync(resolve(out, file), s);
};
rmSync(out, { recursive: true, force: true });
for (const font of ['geist', 'geist-mono']) {
  const src = 'node_modules/@fontsource-variable/' + font;
  copy(src + '/files/' + font + '-latin-wght-normal.woff2', 'assets/' + font + '.woff2');
  copy(src + '/LICENSE', 'assets/' + font + '-license.txt');
}
const files = ['ggrid.js', 'ggrid.umd.js', 'style.css', 'csv.umd.js'];
for (const file of files) for (const dir of ['cdn', 'downloads']) copy('downloads/' + file, dir + '/' + file);
for (const file of ['inventory.html', 'large-data.html', 'editing.html', 'column-layout.html', 'demo.css']) copy('examples/' + file, 'examples/' + file);
for (const file of ['site.css', 'site.js', 'manual.css', 'manual.js', 'mark.svg']) copy('site/' + file, 'assets/' + file);
copy('docs/inventory.png', 'assets/inventory.png');
copy('LICENSE', 'downloads/LICENSE.txt');
await prepare({root, out, copy, write, domain});
const rev = createHash('sha256').update(read('site/labs.mjs')).update(read('site/widgets.css')).update(read('site/terms.css')).update(read('site/manual.js')).update(read('site/manual.css')).update(read('site/manual.mjs')).update(read('site/site.js')).update(read('site/site.css')).digest('hex').slice(0, 10);
const checksums = files.map(f => createHash('sha256').update(read('downloads/' + f)).digest('hex') + '  ' + f);
write('downloads/SHA256SUMS.txt', checksums.join('\n') + '\n');
const icons = {
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  open: 'M6 18 18 6M6 6h12v12',
  down: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  copy: 'M8 8h12v13H8zM4 16H3V3h12v1',
  reset: 'M3 4v6h6M4 10a8.5 8.5 0 1 1 .9 6',
  grid: 'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
  search: 'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 5 6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  globe: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM3 12h18m-9-9q-8 9 0 18 8-9 0-18Z',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  chevron: 'm6 9 6 6 6-6',
  play: 'm6 4 13 8-13 8Z',
};
const icon = name => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const logo = `<img src="/assets/mark.svg" width="30" height="30" alt="">ggrid`;
const pages = {
  ...titles,
  '': ['웹 개발자를 위한 TypeScript 데이터 그리드', 'TypeScript data grid for web developers'],
  'grid/': ['그리드 개발자 문서', 'Grid documentation'],
  'demo/': ['재고 관리 데모', 'Inventory demo'],
  'demo/performance/': ['100만 행 테스트', 'One million rows'],
  'playground/': ['플레이그라운드', 'Playground'],
  'api-reference/': ['API 레퍼런스', 'API reference'],
  'download/': ['다운로드', 'Downloads'],
};
const sitemap = [];
const stage = Array.from({length: 27}, (_, i) =>
  `<path d="M-40,${340+i*7} C350,${220+i*11} 550,${690-i*10} 910,${382-i*8} S1290,${225+i*13} 1600,${8+i*15}"/>`).join('');
const folds = `<svg viewBox="0 0 1500 740" class="folds" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1">${stage}</g></svg>`;
for (const lang of ['ko', 'en']) for (const [path, names] of Object.entries(pages)) {
  const ko = lang === 'ko';
  const t = (a, b) => ko ? a : b;
  const prefix = ko ? '/' : '/en/';
  const url = prefix + path;
  const title = esc(t(...names));
  sitemap.push(domain + url);
  const local = p => prefix + p;
  const nav = (p, label) => `<a href="${local(p)}"${path === p ? ' aria-current="page"' : ''}>${label ?? t(...pages[p])}</a>`;
  const copyBtn = label => `<button type="button" class="tool copy" aria-label="${label || t('코드 복사','Copy code')}" title="${label || t('코드 복사','Copy code')}">${icon('copy')}</button>`;
  // Keep sample addresses in code blocks as plain, copyable text through CDN rewriting.
  const code = (text, label='JavaScript') => `<div class="codebox"><div class="bar">${icon('code')} ${label} ${copyBtn()}</div><pre tabindex="0"><code>${esc(text).replaceAll('@example.com','<span>@</span>example.com')}</code></pre></div>`;
  const ctx = { t, nav, copyBtn, code, local, repo, domain, files, version, icon };
  const book = path==='grid/' || titles[path] ? manual(path,lang,ctx,path==='grid/'?guide(ctx):'',write,rev) : null;
  const descriptions = {
    'grid/':t('그리드, 에디터, 워크, 디자인 개발자 문서와 실무 예제, API, 테마 만들기를 찾아보세요.','Explore grid documentation, editor and design references, recipes, APIs and the theme builder.'),
    'demo/':t('재고표에서 수량을 바꾸고 상품을 검색하고 CSV로 내보내세요.','Edit quantities, filter inventory and export CSV in a live data grid.'),
    'demo/performance/':t('최대 100만 행을 생성하고 처음과 끝으로 이동해 가상 스크롤을 체험하세요.','Generate up to a million rows and jump between them to explore virtual scrolling.'),
    'api-reference/':t('그리드 생성 옵션, 데이터 변경, 선택과 이벤트 API를 확인하세요.','Browse options, data updates, selection and events in the grid API.'),
    'playground/':t('테마와 열 옵션을 고르고 실행 가능한 HTML 코드를 복사하세요.','Choose themes and columns and copy the resulting HTML.'),
    'download/':t('ggrid 자바스크립트, CSS, CSV 플러그인과 파일 검증용 해시를 내려받으세요.','Download ggrid JavaScript, CSS, the CSV plugin and file checksums.'),
  };
  const description = book?.description || descriptions[path] || t('자바스크립트 파일 하나로 편집 가능한 표를 만드세요. 직접 데이터를 정렬하고 100만 행을 스크롤해 보세요.', 'Build an editable grid with one JavaScript file. Try live examples, export filtered data as CSV and scroll through a million rows.');
  const header = `<header class="mast nav"><div class="wrap">
    <a class="skip-link" href="#top">${t('본문으로 이동','Skip to content')}</a>
    <a class="brand" href="${prefix}" aria-label="ggrid ${t('홈','home')}">${logo}</a>
    <nav class="nav-mega" aria-label="${t('주 메뉴','Main')}" id="links">
      <a href="${local('grid/')}"${book?' aria-current="page"':''}>${t('문서','Docs')}</a>
      <details class="examples"><summary${path.startsWith('demo/') ? ' class="selected"':''}>${t('데모','Demos')} ${icon('chevron')}</summary>
        <div>${nav('demo/')}${nav('demo/performance/')}${nav('grid/examples/',t('업무 예제','Examples'))}${nav('grid/advanced/',t('고급 가이드','Recipes'))}</div></details>
      ${nav('playground/') }${nav('api-reference/','API')}${nav('download/')}
    </nav>
    <div class="tools"><a href="${t('/en/', '/') + path}" class="lang" hreflang="${t('en','ko')}" aria-label="${t('English','한국어')}">${icon('globe')} ${t('EN','한국어')}</a>
      <a href="${repo}" class="repo">GitHub ${icon('open')}</a>
      <button class="tool menu" aria-expanded="false" aria-controls="links" aria-label="${t('메뉴','Menu')}">${icon('menu')}</button></div>
  </div></header>`;
  const footer = `<footer class="closing"><div class="wrap footer-columns">
    <div><a class="brand" href="${prefix}">${logo.replace('<img ' , '<img loading="lazy" ')}</a><p>v${version} · <a href="${repo}/blob/main/LICENSE">MIT License</a></p></div>
    <div><strong>${t('개발자 문서','Developers')}</strong>${nav('grid/')}${nav('api-reference/')}${nav('download/')}</div>
    <div><strong>${t('예제','Examples')}</strong>${nav('demo/')}${nav('demo/performance/')}${nav('playground/')}</div>
    <div><strong>${t('새옴 프로젝트','Saeom projects')}</strong><a href="https://saeom.com/">Saeom ${icon('open')}</a><a href="https://work.saeom.com/demo/">${t('Gyeol 워크 데모','Gyeol workspace demo')} ${icon('open')}</a><a href="${repo}">GitHub ${icon('open')}</a></div>
    </div></footer>`;
  const inventory = full => `<div class="inventory app-frame" data-full="${full}">
    <div class="invbar"><div class="filename">${icon('grid')} ${full?t('재고 현황','Inventory'):'inventory.csv'}</div>
      <label class="search">${icon('search')}<input aria-label="${t('상품 또는 창고 검색','Search products or warehouses')}" id="query" type="search" placeholder="${t('검색','Search')}"></label>
      <button class="tool" id="restore" aria-label="${t('초기화','Reset')}" title="${t('초기화','Reset')}">${icon('reset')}</button>
      <button class="tool csv" id="export" aria-label="${t('CSV 저장','Export CSV')}" title="${t('CSV 저장','Export CSV')}">${icon('down')}<span>CSV</span></button>
    </div>
    <div id="inventory"></div>
    <div class="invfoot"><output id="count" aria-live="polite"></output>${full?`<span>${t('재고를 두 번 눌러 수정하세요.','Double-click stock to edit.')}</span>`:`<a href="${local('demo/')}">${t('전체 화면으로 보기','Full demo')} ${icon('open')}</a>`}</div>
    </div>`;
  const playground = `<div class="workspace app-frame" data-visual><div class="options">
    <label>${t('테마','Theme')} <select id="theme">${['Dark','Light','Quartz','Excel','GitHub','Nord','Material'].map(n=>`<option value="${n.toLowerCase()}">${n}</option>`).join('')}</select></label>
    <label>${t('행 높이','Row height')} <input id="density" aria-label="${t('행 높이','Row height')}" type="range" min="28" max="58" value="42"><output for="density">42px</output></label>
    ${[['edit','수량 편집','Editing'],['pin','첫 열 고정','Pin first column'],['sum','합계','Totals'],['lines','세로선','Vertical lines']].map(([k,a,b])=>`<label><input type="checkbox" id="${k}" ${k==='lines'?'':'checked'}>${t(a,b)}</label>`).join('')}
    <button class="tool" id="defaults" title="${t('초기화','Reset')}" aria-label="${t('초기화','Reset')}">${icon('reset')}</button>
    </div><div class="pair"><div id="preview"></div><div class="codebox">
      <div class="bar">${icon('code')} <label for="html-code">${t('실행 가능한 HTML','Runnable HTML')}</label> ${copyBtn()}</div>
      <textarea id="html-code" readonly spellcheck="false" wrap="off"></textarea></div></div></div>
    <div class="save"><button class="btn primary" type="button" id="save">${t('HTML 저장','Save HTML')} ${icon('down')}</button></div>`;
  const home = `<section class="hero hero--split" data-enter aria-labelledby="hero-h">
    ${folds}<div class="wrap"><div class="hero-text hero__grid">
      <div class="hero__text">
        <p class="kicker">v${version} &nbsp;·&nbsp; MIT License</p>
        <h1 id="hero-h">${t('웹 개발자를 위한 <br><em>TypeScript</em><br>데이터 그리드','<em>TypeScript</em> <br>data grid for<br>web developers')}</h1>
        <p class="lead">${t('JS 파일 하나로 정렬, 필터, 셀 편집을 구현하세요. React, Vue, Svelte에서도 같은 열 설정을 쓸 수 있습니다.','Add sorting, filters and cell editing with one script. Reuse the same columns in React, Vue and Svelte.')}</p>
        <div class="actions"><a class="btn primary" href="${local('demo/')}">${t('데모 열기','Try the demo')} ${icon('arrow')}</a><a class="btn secondary" href="${local('grid/')}">${t('시작하기','Get started')}</a></div>
        <div class="snippet"><code>${esc('<script src="' + domain + '/cdn/ggrid.js"></script>')}</code>${copyBtn(t('스크립트 태그 복사','Copy script tag'))}</div>
      </div>
      <div class="hero__media" data-visual>${inventory(false)}</div>
    </div></div>
  </section>
  <section class="lab" aria-labelledby="lab-title"><div class="wrap">
    <h2 id="lab-title" data-moment="letters-assemble">${t('나만의 그리드 만들기','Configure your grid')}</h2>
    <p>${t('옵션을 바꾸고 코드를 복사하거나 HTML 파일로 저장하세요.','Adjust the options and save the generated code as an HTML file.')}</p>
    ${playground}</div></section>`;
  function demo(performance) {
    return `<div class="demo-tabs">${nav('demo/')} ${nav('demo/performance/')}</div>
      <h1>${title}</h1><p>${performance?t('행 수를 바꾸고 첫 행과 마지막 행 사이를 이동해 보세요. 선택한 데이터는 브라우저 메모리에서 생성됩니다.','Change the row count and jump between positions. Your browser generates and stores all rows in memory.'):t('Seoul을 검색하고 USB-C 허브의 재고를 48에서 80으로 바꿔 보세요. 변경 사항은 이 페이지에만 적용됩니다.','Search for Seoul and change the USB-C hub stock from 48 to 80. Edits last until you leave or reset the page.')}</p>
      ${performance?`<div class="perf"><div class="options">
        <label>${t('행 수','Rows')} <select id="size"><option value="10000">10,000</option><option value="100000">100,000</option><option value="1000000">1,000,000</option></select></label>
        <button id="first">${t('처음','First')}</button><button id="middle">${t('중간','Middle')}</button><button id="last">${t('마지막','Last')}</button>
        <output id="rendered" aria-live="polite"></output></div><div id="big"></div></div>`:inventory(true)}
      <div class="under"><a href="/examples/${performance?'large-data':'inventory'}.html">${t('기본 예제 열기','Open standalone example')} ${icon('open')}</a>
      <a href="${repo}/blob/main/examples/${performance?'large-data':'inventory'}.html">${t('기본 예제 소스 보기','View example source')} ${icon('code')}</a></div>`;
  }
  let content = '';
  switch(path) {
    default: content=book?.html || ''; break;
    case 'api-reference/': content=reference(ctx); break;
    case 'download/': content=download(ctx); break;
    case 'playground/': content=`<h1>${title}</h1><p>${t('그리드 설정을 바꾼 뒤 생성된 코드를 복사해 HTML 파일로 저장하세요. 테마와 열 설정을 그대로 가져갈 수 있습니다.','Try different grid settings. Copy the generated HTML to keep your theme and column options.')}</p>${playground}`; break;
    case 'demo/': case 'demo/performance/': content=demo(path !== 'demo/'); break;
  }
  write(url.slice(1) + 'index.html', `<!doctype html>
<html lang="${lang}" data-type="software" data-radius="sharp" data-buttons="pill" data-motion="on" data-ground="sand">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="page-type" content="software"><meta name="site-kind" content="software">
<title>${title} · ggrid</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${domain+url}">
<link rel="alternate" hreflang="ko" href="${domain}/${path}"><link rel="alternate" hreflang="en" href="${domain}/en/${path}">
<meta property="og:title" content="${title} · ggrid"><meta property="og:description" content="${description}">
<meta property="og:url" content="${domain+url}"><meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image"><meta property="og:image" content="${domain}/assets/inventory.png"><meta name="theme-color" content="#0a0d14">
<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
<link rel="preload" href="/assets/geist.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/cdn/style.css?v=${version}">
<link rel="stylesheet" href="/assets/site.css?v=${rev}">
<script defer src="/cdn/ggrid.umd.js?v=${version}"></script>
${!path || path==='demo/'?`<script defer src="/cdn/csv.umd.js?v=${version}"></script>`:''}
<script defer src="/assets/site.js?v=${rev}"></script>
${book?.head || ''}
</head>
<body data-article="${book?.article || ''}" class="${path?'inner':'home'}">
<!-- Software · split · blue-black-cornflower · Geist · stack · silk-folds · letters-assemble -->
${header}
<main id="top" tabindex="-1">${path?`<div class="wrap page">${content}</div>`:home}</main>
${footer}<div class="toast" id="toast" role="status"></div>
</body></html>`);
}
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemap.map(url=>'<url><loc>'+url+'</loc></url>').join('')}</urlset>`);
write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: '+domain+'/sitemap.xml\n');
console.log('Built', sitemap.length, 'pages in dist/');
