(() => {
  const menu = $('.manual-menu');
  const narrow = matchMedia('(max-width: 850px)');
  const selected = menu.querySelector('[aria-current]');
  function sizeMenu() { menu.open = !narrow.matches; }
  sizeMenu();
  narrow.addEventListener('change',sizeMenu);
  const list = $('.manual-list');
  function showCurrent() {
    if (selected && menu.open) list.scrollTop = Math.max(0,selected.getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop-130);
  }
  menu.addEventListener('toggle',showCurrent);
  showCurrent();
  const input = $('#manual-search');
  const books = [...menu.querySelectorAll('.book')];
  const initial = books.map(b => b.open);
  input.oninput = () => {
    const q = input.value.trim().toLowerCase();
    let hits=0;
    books.forEach((book,i) => {
      const links = [...book.querySelectorAll('a')];
      for (const a of links) {
        a.hidden = !(a.dataset.topic+' '+a.textContent).toLowerCase().includes(q);
        if (!a.hidden) hits++;
      }
      book.hidden = links.every(a => a.hidden);
      book.open = q ? !book.hidden : initial[i];
      for (const b of book.querySelectorAll('b')) b.hidden=!!q;
      book.querySelector('small').textContent=links.filter(a=>!a.hidden).length;
    });
    list.querySelector('p').hidden = !!hits;
    list.firstElementChild.hidden=!!q;
    list.scrollTop=0;
    if (!q) showCurrent();
  };
  input.onkeydown = e => {
    if(e.key!=='Enter' || !input.value.trim()) return;
    const matches=[...menu.querySelectorAll('a[data-topic]:not([hidden])')];
    const exact=matches.find(a=>a.textContent.toLowerCase()===input.value.trim().toLowerCase());
    (exact||matches[0])?.click();
  };
  let preferred;
  try { preferred = localStorage.getItem('ggrid-code'); } catch {}
  function choose(key) {
    for (const block of document.querySelectorAll('.variants')) {
      const buttons = [...block.querySelectorAll('[data-language]')];
      const active = buttons.find(b=>b.dataset.language===key) || buttons[0];
      for (const b of buttons) b.setAttribute('aria-pressed', String(b===active));
      for (const pane of block.querySelectorAll('[data-pane]')) pane.hidden=pane.dataset.pane!==active.dataset.language;
    }
  }
  choose(preferred);
  for(const btn of document.querySelectorAll('[data-language]')) btn.onclick=()=>{
    const top=btn.getBoundingClientRect().top;
    choose(btn.dataset.language);
    scrollBy(0,btn.getBoundingClientRect().top-top);
    try { localStorage.setItem('ggrid-code',btn.dataset.language); } catch {}
  };
  const lexicon=$('.lexicon');
  if(lexicon){
    const words=[...lexicon.querySelectorAll('[data-group]')];
    const query=lexicon.querySelector('input'), category=lexicon.querySelector('select');
    query.oninput=category.onchange=()=>{
      for(const w of words) w.hidden=!!(category.value && category.value!==w.dataset.group) ||
        !(w.id+' '+w.textContent).toLowerCase().includes(query.value.trim().toLowerCase());
      lexicon.querySelector('output').textContent=words.filter(w=>!w.hidden).length;
    };
    for(const b of lexicon.querySelectorAll('[data-symbol]')) b.onclick=async()=>{
      try{await navigator.clipboard.writeText(b.textContent);notify(t('기호를 복사했습니다.','Copied symbol.'));}
      catch{window.getSelection().selectAllChildren(b);}
    };
  }
  if(!$('#theme-sample')) return;
  const base=$('#theme-base'), name=$('#theme-id'), box=$('#theme-sample');
  const fields = {bg:t('배경','Background'),fg:t('글자','Text'),'header-bg':t('머리글','Header'),border:t('테두리','Border'),accent:t('강조','Accent')};
  const grid=ggrid.createGrid(box,{locale,theme:base.value,columns:[
    {field:'name',header:t('상품명','Product'),flex:1},{field:'qty',header:t('수량','Qty'),type:'number',width:88,editable:true}],
    rows:['Desk lamp','USB hub','Headphones','Tablet','Speaker','Camera'].map((name,i)=>({name,qty:12+i*8})),totals:true});
  const root=box.querySelector('.gg-root')||box;
  const inputs={},defaults={};
  const key='ggrid-theme-source';
  function update() {
    const id=name.value.replace(/[^a-z0-9_-]/gi,'') || 'mine';
    const lines=[];
    for(const [k,ctrl] of Object.entries(inputs)) {
      root.style.setProperty('--gg-'+k,ctrl.value);
      lines.push('  --gg-'+k+': '+ctrl.value+';');
    }
    const css=`.gg-theme-${id}.gg-theme-${id} {\n${lines.join('\n')}\n}`;
    $('.theme-editor + .codebox code').textContent=css;
    try { localStorage.setItem(key,JSON.stringify({css,base:base.value})); } catch {}
    return css;
  }
  for(const [k,label] of Object.entries(fields)){
    const row=document.createElement('label');
    const field=document.createElement('input');
    field.type='color'; inputs[k]=field; field.oninput=update;
    const reset=document.createElement('button');reset.textContent='↺';
    reset.setAttribute('aria-label',label+' '+t('초기화','Reset'));
    reset.onclick=e=>{e.preventDefault();field.value=defaults[k];update();};
    row.append(label,field,reset);$('#variables').append(row);
  }
  function apply(text='') {
    grid.setTheme(base.value);
    const css=text.match(/\.gg-theme-([\w-]+)/);
    if(css) name.value=css[1];
    for(const k of Object.keys(fields)) root.style.removeProperty('--gg-'+k);
    for(const [k,ctrl] of Object.entries(inputs)) {
      const v=getComputedStyle(root).getPropertyValue('--gg-'+k).trim();
      const fallback=/^#[0-9a-f]{3}$/i.test(v)?v.replace(/[0-9a-f]/gi,c=>c+c):v;
      defaults[k]=/^#[0-9a-f]{6}$/i.test(fallback)?fallback:'#ffffff';
      ctrl.value=text.match(new RegExp('--gg-'+k+'\\s*:\\s*(#[\\da-f]{6})','i'))?.[1]||defaults[k];
    }
    update();
  }
  name.oninput=update;
  base.onchange=()=>apply();
  $('#read-css').onclick=()=>apply($('.chapter textarea').value);
  $('#save-css').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([update()],{type:'text/css'}));
    a.download='theme.css';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  let stored;
  try { stored=JSON.parse(localStorage.getItem(key)); } catch {}
  if(stored && [...base.options].some(o=>o.value===stored.base)) base.value=stored.base;
  apply(typeof stored?.css==='string'?stored.css:'');
})();
