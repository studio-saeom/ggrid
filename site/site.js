'use strict';
const $ = sel => document.querySelector(sel);
const ko = document.documentElement.lang === 'ko';
const t = (kr, en) => ko ? kr : en;
const locale = ko ? ggrid.ko : ggrid.en;
const menu = $('.menu');
const demos = $('.examples');
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  $('#links').classList.toggle('expanded', open);
  if (!open) demos.open = false;
}
menu.onclick = () => setMenu(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', e => {
  if (!demos.contains(e.target)) demos.open = false;
  if (!e.target.closest('.mast')) setMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (demos.open) { demos.open = false; demos.querySelector('summary').focus(); }
  else if ($('#links').classList.contains('expanded')) { setMenu(false); menu.focus(); }
});
let clearToast;
function notify(text) {
  const toast = $('#toast');
  toast.textContent = text;
  clearTimeout(clearToast);
  clearToast = setTimeout(() => { toast.textContent = ''; }, 2300);
}
for (const button of document.querySelectorAll('button.copy')) {
  button.onclick = async () => {
    const code = button.closest('.codebox,.snippet').querySelector('code,textarea');
    try {
      await navigator.clipboard.writeText(code.value ?? code.textContent);
      notify(t('코드를 복사했습니다.', 'Code copied.'));
    } catch {
      const selection = window.getSelection();
      if (code.select) code.select(); else selection.selectAllChildren(code);
      notify(t('선택한 코드를 복사하세요.', 'Copy the selected code.'));
    }
  };
}

const items = [
  ['AU-104','스튜디오 헤드폰','Headphones','Amsterdam',184,36,[3,6,5,8,6,9,10,8,9,13,12,16,14,18]],
  ['IO-215','USB-C 허브','USB-C hub','Seoul',48,40,[3,4,8,9,5,6,9,7,11,9,10,5,7,6]],
  ['KB-320','기계식 키보드','Keyboard','Austin',256,72,[2,4,7,6,7,12,9,7,8,14,16,13,16,17]],
  ['DS-412','모니터 암','Monitor arm','Seoul',32,32,[16,14,15,12,9,11,8,9,10,6,7,4,5,2]],
  ['LT-508','데스크 조명','Desk lamp','Amsterdam',96,25,[5,7,6,10,12,9,7,8,11,9,12,14,11,15]],
  ['IO-614','무선 마우스','Mouse','Austin',132,48,[4,8,10,6,9,8,7,10,11,10,12,11,14,17]],
  ['DS-725','노트북 스탠드','Laptop stand','Seoul',56,44,[9,7,5,8,11,12,10,12,10,8,9,5,4,6]],
];
const glyphs = [
  'M3 14v-2a9 9 0 0 1 18 0v2M3 13h5v8H5a2 2 0 0 1-2-2Zm18 0h-5v8h3a2 2 0 0 0 2-2Z',
  'M4 8h16v11H4ZM12 8V4h5M7 12v3m5-3v3m5-3v3',
  'M2 5h20v14H2ZM5 9h.5M9 9h.5M13 9h.5M17 9h.5M5 12h.5M9 12h.5M13 12h.5M17 12h.5M8 15h8',
  'M2 4h20v13H2Zm10 13v4m-5 0h10',
  'm5 20 4-7-4-7m0 0 7-3m-1 6 4-4 6 6-6 4Zm-9 12h10',
  'M5 10a7 7 0 0 1 14 0v5a7 7 0 0 1-14 0Zm7-4v4',
  'M4 5h16v12H4Zm0 12-2 3h20l-2-3',
];
function inventory() {
  const full = $('.inventory').dataset.full === 'true';
  const query = $('#query');
  let rows, grid, allColumns, lastMode;
  const headings = {
    item:t('상품명','Product'), stock:t('재고','Stock'),
    sales:t('14일 판매','14-day sales'), status:t('상태','Status'),
  };
  function product({ el, ctx }) {
    const row = ctx.row;
    const mark = document.createElement('span');
    mark.className = 'itemmark mark-' + row.icon;
    mark.innerHTML = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${glyphs[row.icon]}"/></svg>`;
    const label = document.createElement('span');
    label.className = 'item';
    label.textContent = row.item;
    const sku = document.createElement('small');
    sku.textContent = row.sku;
    label.append(sku);
    el.append(mark, label);
  }
  const state = row => row.stock === row.reserved ? 2 : row.stock - row.reserved < 20 ? 1 : 0;
  const statuses = ko ? ['판매 중','재고 부족','품절'] : ['In stock','Low stock','Sold out'];
  function status({ el, ctx, formatted }) {
    const pill = document.createElement('span');
    pill.className = 'state s' + state(ctx.row);
    pill.textContent = formatted;
    el.append(pill);
  }
  function chart(args) {
    const c = ['#66c1ff','#ffc272','#fd8891'][state(args.ctx.row)];
    ggrid.sparklineRenderer({ ...args, params: { width: full ? 120 : 90, height: 24, type: 'area', color:c } });
  }
  function count() {
    const n = grid.api.view.length;
    $('#count').textContent = t('상품 ' + n + '개', n + (n === 1 ? ' product' : ' products'));
  }
  function reset() {
    grid?.destroy();
    query.value = '';
    rows = items.map(([sku,kr,en,site,stock,reserved,sales], icon) => ({
      sku, item:t(kr,en), site, stock, reserved, sales, icon, kr, en,
    }));
    grid = ggrid.createGrid('#inventory', {
      theme:'dark', locale, rows, overscan:full ? 4 : 0, rowHeight:full ? 60 : 58, headerHeight:42,
      getRowId:r=>r.sku, verticalLines:false, selectionMode:'range',
      renderers: { product, status, chart },
      totals:full ? 'bottom' : undefined,
      columns:[
        { field:'item', header:headings.item, renderer:'product', flex:1, minWidth:full ? 190 : 164, pinned:full && window.innerWidth > 640 ? 'left' : undefined },
        { field:'sku', header:'SKU', hidden:true },
        ...(full ? [{field:'site',header:t('창고','Warehouse'),width:148}] : []),
        { field:'sales', header:headings.sales, width:full ? 160 : 120, sortable:false, filterable:false, renderer:'chart' },
        { field:'stock', header:headings.stock, type:'number', width:full ? 118 : 84, editable:true, aggregate:'sum',
          valueSetter:({row}, value) => {
            if (Number.isSafeInteger(value) && value >= row.reserved) row.stock = value;
            else notify(t('예약 수량 이상의 정수를 입력하세요.','Enter a whole number at least as high as reserved stock.'));
          } },
        ...(full ? [
          { field:'reserved', header:t('예약','Reserved'), type:'number',width:118,aggregate:'sum' },
          { id:'free', header:t('판매 가능','Available'), type:'number',width:126,aggregate:'sum', valueGetter:({row})=>row.stock-row.reserved },
        ] : []),
        { id:'status', header:headings.status, width:full ? 135 : 116, renderer:'status', valueGetter:({row})=>statuses[state(row)] },
      ],
      plugins:[ggridCsv.csvPlugin({filename:'inventory',drop:false,visibleOnly:false})],
    });
    allColumns = grid.api.options.columns;
    lastMode = '';
    adapt();
    grid.api.on('viewChanged',count);
    count();
  }
  function adapt() {
    const width = $('#inventory').clientWidth;
    const mode = width < 370 ? 'small' : width < 505 ? 'medium' : 'wide';
    if (mode === lastMode) return;
    lastMode = mode;
    const cols = allColumns.map(c=>({...c}));
    const product = cols.find(c=>c.field==='item');
    product.pinned = full && mode==='wide' && width>640 ? 'left' : undefined;
    if (mode === 'wide') { grid.setColumns(cols); return; }
    product.minWidth = mode==='small' ? 122 : 153;
    const stock = cols.find(c=>c.field==='stock');
    stock.width = mode==='small'?72:82;
    const status = cols.find(c=>c.id==='status');
    status.width = mode==='small'?94:104;
    const rest = cols.filter(c=>![product,stock,status].includes(c) && (full || c.field!=='sales'));
    grid.setColumns([product,stock,status,...rest]);
  }
  reset();
  new ResizeObserver(adapt).observe($('#inventory'));
  query.oninput = () => {
    const q = query.value.trim().toLowerCase();
    grid.setRows(rows.filter(r=>[r.sku,r.kr,r.en,r.site].some(v=>v.toLowerCase().includes(q))));
    count();
  };
  $('#restore').onclick = reset;
  $('#export').onclick = () => grid.api.exportCsv();
}

function playground() {
  const host = $('#preview');
  const options = $('.workspace .options');
  const snippet = $('#html-code');
  $('#save').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([snippet.value],{type:'text/html;charset=utf-8'}));
    link.download = 'my-grid.html';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href), 1500);
  };
  const rows = items.map(([id,kr,en,site,stock])=>({id,product:t(kr,en),site,stock}));
  let grid;
  function update() {
    const columns = [
      { field:'product', header:t('상품명','Product'), minWidth:168, flex:1, ...($('#pin').checked ? { pinned:'left' } : {}) },
      { field:'site', header:t('창고','Warehouse'), width:150 },
      { field:'stock', header:t('재고','Stock'), type:'number', editable:$('#edit').checked, width:110, aggregate:'sum' },
    ];
    if (host.clientWidth < 460) columns.push(...columns.splice(1,1));
    const config = {
      theme:$('#theme').value,
      rowHeight:Number($('#density').value),
      verticalLines:$('#lines').checked,
      ...($('#sum').checked ? { totals:'bottom' } : {}),
      columns, rows,
    };
    options.querySelector('output').textContent = config.rowHeight+'px';
    grid?.destroy();
    grid = ggrid.createGrid(host, { ...config, locale, getRowId:row=>row.id });
    const source = () => {
      const settings = JSON.stringify(config,null,2).slice(1,-1).replaceAll('<','\\u003c');
      snippet.value = `<!doctype html>
<meta charset="utf-8">
<div id="grid" style="height:400px"></div>
<script src="https://grid.saeom.com/cdn/ggrid.js"></script>
<script>
ggrid.createGrid('#grid', {
  locale: ggrid.${t('ko','en')},
  getRowId: row => row.id,${settings}
});
</script>`;
    };
    source();
    grid.api.on('editCommit', source);
  }
  options.addEventListener('input',update);
  $('#defaults').onclick = () => {
    $('#theme').value='dark'; $('#density').value=42;
    for (const box of options.querySelectorAll('[type=checkbox]')) box.checked=box.defaultChecked;
    rows.forEach((r,i)=>{r.stock=items[i][4];});
    update();
  };
  update();
}
function performanceDemo() {
  const size = $('#size');
  const regions = ko ? ['동부','서부','남부','북부'] : ['East','West','South','North'];
  const grid = ggrid.createGrid('#big', {
    locale, theme:'dark', getRowId:r=>r.id, rows:[], rowHeight:38, columns:[
      {field:'id', header:t('행 번호','Row ID'),width:146,type:'number',pinned:'left'},
      {field:'region', header:t('지역','Region'),flex:1,minWidth:128},
      {field:'orders', header:t('주문 건수','Orders'),flex:1,minWidth:148,type:'number'},
      {field:'units',header:t('판매 수량','Units sold'),flex:1,minWidth:152,type:'number'},
    ],
  });
  let frame;
  function report() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(()=>{
      const n = grid.body.querySelectorAll('.gg-row[data-idx]').length;
      $('#rendered').textContent = t('DOM에 표시된 행 '+n+'개', n+' rows mounted');
    });
  }
  const observer = new MutationObserver(report);
  observer.observe(grid.body,{childList:true,subtree:true});
  function load() {
    const rows = Array.from({length:Number(size.value)},(_,i)=> {
      const orders = i*53%997+1;
      return {id:i+1,region:regions[i%4],orders,units:orders*(1+i%7)};
    });
    grid.setRows(rows);
    grid.scrollToRow(0,'start');
    report();
  }
  size.onchange = load;
  $('#first').onclick=()=>grid.scrollToRow(0,'start');
  $('#middle').onclick=()=>grid.scrollToRow(Math.floor(grid.api.view.length/2),'center');
  $('#last').onclick=()=>grid.scrollToRow(grid.api.view.length-1,'end');
  load();
}
if ($('#inventory')) inventory();
if ($('#preview')) playground();
if ($('#big')) performanceDemo();
if ($('#tutorial')) {
  ggrid.createGrid('#tutorial', { locale, theme:'dark', getRowId:row=>row.id, totals:'bottom',
    columns:[{ field:'name',header:t('상품','Product'),flex:1 },{field:'stock',header:t('재고','Stock'),type:'number',editable:true,aggregate:'sum'}],
    rows:[{id:1,name:'USB-C hub',stock:48},{id:2,name:'Desk lamp',stock:96}] });
}
const heading = $('[data-moment="letters-assemble"]');
if (heading && !matchMedia('(prefers-reduced-motion:reduce), (max-width:640px)').matches) {
  const letters = Array.from(heading.textContent, (ch,i) => {
    const span = document.createElement('span');
    span.textContent = ch === ' ' ? '\u00a0' : ch;
    span.style.setProperty('--i',i);
    return span;
  });
  heading.replaceChildren(...letters);
  const observer = new IntersectionObserver(([entry])=>{
    if (!entry.isIntersecting) return;
    heading.classList.add('assemble');
    observer.disconnect();
  });
  observer.observe(heading);
}
