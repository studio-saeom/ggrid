import { buildLabs, labPath, group } from './labs.mjs';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { packages, globalShim } from '../scripts/packages.mjs';

const sections = {
  grid: ['그리드','Grid'], start: ['시작 안내','Overview'], work: ['워크','Work'],
  editor: ['에디터','Editor'], design: ['디자인','Design'],
};
const json = name => JSON.parse(readFileSync(new URL('./manual/' + name + '.json',import.meta.url)));
const sample = {ko:json('sample.ko').sample,en:json('sample.en').sample};
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const urlFor = (area,id) => area + '/' + id + '/';
const docs = {};
const lookup = new Map();
export const titles = {};
for (const lang of ['ko','en']) {
  docs[lang] = Object.entries(sections).flatMap(([area,names]) =>
    json(area+'.'+lang).map(p => {
      const path = urlFor(area,p.id);
      (titles[path] ??= []).push(p.title);
      lookup.set(p.id,path);
      return {...p,path,area,areaTitle:names[lang==='ko'?0:1]};
    }));
}
const extensions = packages.filter(p => /^@ggrid\/(headless|plugin-)/.test(p.name))
  .map(p=>({...p, file:p.name.replace(/^@ggrid\/(plugin-)?/,'')+'.umd.js'}));

export async function prepare({root, out, copy, write, domain}) {
  for (const p of extensions) {
    if (p.file==='csv.umd.js') continue;
    await build({absWorkingDir:root,entryPoints:[p.dir+'/src/index.ts'],outfile:out+'/cdn/'+p.file,
      bundle:true,target:'es2020',format:'iife',globalName:p.umd,plugins:[globalShim()],minify:true});
  }
  const index=[];
  const overview=['# ggrid','',domain+'/en/grid/', 'JavaScript: ggrid.createGrid(element, { columns, rows })',
    'Load '+domain+'/cdn/ggrid.js before creating a grid. External plugins load after it.',
    ...extensions.map(p=>p.umd+' · '+domain+'/cdn/'+p.file),''];
  const full=[];
  await buildLabs({docs,root,out,write,sample,toolbar,log});
  copy('node_modules/@fontsource/material-symbols-rounded/files/material-symbols-rounded-latin-400-normal.woff2','assets/symbols.woff2');
  copy('node_modules/@fontsource/material-symbols-rounded/LICENSE','assets/symbols-license.txt');
  copy('site/terms.css','assets/terms.css');
  copy('site/widgets.css','assets/widgets.css');
  for (const lang of ['ko','en']) for (const p of docs[lang]) {
    const url=domain+(lang==='ko'?'/':'/en/')+p.path;
    index.push({lang,title:p.title,url,separate:p.separate});
    if (!p.separate && (p.area==='grid'||p.id==='headless')) {
      overview.push('- ['+p.title+']('+url+')');
      full.push('## '+p.title,'',url,p.lead);
      for (const s of p.sections) {
        if (s.height) full.push('### '+s.h,source(s,lang).html);
        if (p.id==='api') full.push(s.h,...(s.table||[]).map(row=>row.join(' | ')));
      }
    }
  }
  write('llms.json',JSON.stringify({
    name:'ggrid', pages:index, setup:overview.slice(2,5),
    plugins:extensions.map(p=>({name:p.name,global:p.umd,script:domain+'/cdn/'+p.file})),
    api:docs.en.find(p=>p.id==='api').sections.map(s=>({title:s.h,entries:s.table || []})),
    terms:docs.en.flatMap(p=>p.sections.flatMap(s=>(s.terms||[]).map(e=>({
      book:p.area,en:e.en,ko:e.ko,sym:e.sym,doc:lookup.has(e.doc)?'/en/'+lookup.get(e.doc):'/en/'+p.path+'#w-'+e.id,
    })))),
  },null,2));
  write('llms.txt',overview.join('\n'));
  write('llms-full.txt',[...overview,...full].join('\n'));
}

function toolbar(el, actions) {
  const bar=document.createElement('div');
  bar.className='demo-toolbar';
  for (const [key,handler] of Object.entries(actions)) {
    const b=document.createElement('button');
    b.type='button';
    b.textContent=key;
    b.onclick=handler;
    bar.append(b);
  }
  el.before(bar);
}
function log(el,msg) {
  const box=el.parentNode.querySelector('output') || document.createElement('output');
  box.textContent=msg;
  el.after(box);
}

// A live example and the HTML shown in its copy tab share the same setup.
function source(s,lang) {
  const deps=extensions.filter(p=>s.code.includes(p.umd+'.'));
  const helpers=[
    s.code.includes('sample(')?sample[lang]:'',
    s.code.includes('toolbar(')?toolbar.toString():'',
    s.code.includes('log(el,')?log.toString():'',
  ].filter(Boolean).join('\n\n');
  const js=s.code.replace('ggrid.createGrid(el, {',"ggrid.createGrid(el, { theme: 'dark', locale: ggrid."+lang+",");
  const body=helpers+'\n\n'+js;
  const scripts=['ggrid.js',...deps.map(p=>p.file)].map(file=>'https://grid.saeom.com/cdn/'+file);
  const html=`<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<title>ggrid</title>
<div><div id="demo" style="height:${s.height}px"></div></div>
${scripts.map(url=>`<script src="${url}"></script>`).join('\n')}
<script>
const el = document.getElementById('demo');
${body}
</script>
</html>`;
  const imports=[...(js.includes('ggrid.')?["import * as ggrid from '@ggrid/grid';","import '@ggrid/grid/style.css';"]:[]),
    ...deps.map(p=>`import * as ${p.umd} from '${p.name}';`)].join('\n');
  const cleanup=js.includes('ggrid.createGrid')?'grid.destroy();':'';
  const mount=`function mount(host) {
  const el = document.createElement('div');
  el.style.height = '${s.height}px';
  host.append(el);
${body.replace(/^ggrid.createGrid/m,'const grid = ggrid.createGrid').split('\n').map(l=>'  '+l).join('\n')}
  return () => { ${cleanup} host.replaceChildren(); };
}`;
  const variants={
    html,
    ts:imports+"\n\nconst el = document.getElementById('demo')!;\n"+body,
    react:`import { useRef, useEffect } from 'react';
${imports}

${mount}

export default function Demo() {
  const host = useRef(null);
  useEffect(() => mount(host.current), []);
  return <div ref={host} />;
}`,
    vue:`<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
${imports}

${mount}

const box = ref(null);
let dispose;
onMounted(() => { dispose = mount(box.value); });
onBeforeUnmount(() => dispose?.());
</script>
<template><div ref="box"></div></template>`,
    svelte:`<script>
import { onMount } from 'svelte';
${imports}

${mount}

let box;
onMount(() => mount(box));
</script>
<div bind:this={box}></div>`,
  };
  return {js,html,body,variants,deps};
}

function inline(str,local) {
  if(!str)return '';
  return str.split(/(`[^`\n]+`)/g).map((s,i)=>i%2?'<code>'+esc(s.slice(1,-1))+'</code>':
    esc(s).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(\/([\w./-]+)\)/g,(_,label,id)=>{
      const href=lookup.has(id)?local(lookup.get(id)):'/'+id;
      return `<a href="${href}">${label}</a>`;
    }).replaceAll('\n','<br>')).join('');
}
const slug=s=>s.toLowerCase().replace(/[^\w가-힣]+/g,'-').replace(/^-|-$/g,'');
function sidebar(list,path,{local,t}) {
  const search=t('문서 검색','Search docs');
  return `<details class="manual-menu" open><summary>${t('문서 목차','Documentation')} · ${list.length}</summary>
  <nav aria-label="${t('전체 문서','All documentation')}">
  <input type="search" id="manual-search" aria-label="${search}" placeholder="${search}">
  <div class="manual-list"><a href="${local('grid/')}" ${path==='grid/'?'aria-current="page"':''}>${t('빠른 시작','Quick start')}</a>
  ${Object.keys(sections).map(area=>{
    const group=list.filter(p=>p.area===area);
    let prev;
    return `<details class="book" ${path.startsWith(area+'/')?'open':''}><summary>${group[0].areaTitle}<small>${group.length}</small></summary>
     ${group.map(p=>{
       const heading=prev===p.group?'':`<b>${esc(p.group)}</b>`;
       prev=p.group;
       const text=[p.areaTitle,p.group,p.title,p.id,...p.sections.map(s=>s.h)].join(' ');
       return heading+`<a href="${local(p.path)}" data-topic="${esc(text)}" ${p.path===path?'aria-current="page"':''}>${esc(p.label)}</a>`;
     }).join('')}</details>`;
  }).join('')}
  <p hidden role="status">${t('일치하는 문서가 없습니다.','No matching documents.')}</p></div></nav></details>`;
}
function dictionary(terms,p,lang,{t,local}) {
  const filter=t('이름이나 기호로 검색','Find a name or symbol');
  const cats=[...new Set(terms.map(e=>e.cat))];
  return `<div class="lexicon"><div class="word-filter">
    <input type="search" placeholder="${filter}" aria-label="${filter}">
    <select aria-label="${t('분류','Category')}"><option value="">${t('모든 분류','All categories')}</option>${cats.map(c=>`<option>${esc(c)}</option>`).join('')}</select><output>${terms.length}</output></div>
    <div class="words">${terms.map(e=>{
      const url=lookup.get(e.doc);
      return `<section id="w-${e.id}" data-group="${esc(e.cat)}">
        <div class="term-example"><div class="gw gw-dark dc-mini">${e.markup}</div></div>
        <h3>${esc(e[lang])} <small>${esc(t(e.en,e.ko))}</small></h3>
        <button type="button" data-symbol title="${t('기호 복사','Copy symbol')}"><code>${esc(e.sym)}</code></button>
        <p>${esc(e.description)}</p>${url?`<a href="${local(url)}">${t('가이드','Guide')} →</a>`:''}</section>`;
    }).join('')}</div></div>`;
}
function builder({t,code}){
  return `<div class="theme-editor">
    <div class="theme-controls"><label>${t('이름','Name')} <input id="theme-id" value="mine" maxlength="40"></label>
    <label>${t('바탕','Base')} <select id="theme-base"><option>dark</option><option>light</option><option>midnight</option><option>mint</option></select></label>
    <div id="variables"></div><button id="save-css">${t('CSS 다운로드','Download CSS')}</button></div>
    <div id="theme-sample"></div></div>
    ${code('','CSS')}
    <details><summary>${t('코드 불러오기','Load code')}</summary><textarea aria-label="CSS" rows="6"></textarea><button id="read-css">${t('적용','Apply')}</button></details>`;
}
function snippets(values,{code,t}){
  const names={js:'JavaScript',ts:'TypeScript',tsx:'TSX',vue:'Vue',react:'React',svelte:'Svelte',sh:'Shell',html:'HTML',json:'JSON',css:'CSS'};
  const entries=Object.entries(values);
  if(entries.length===1)return code(entries[0][1],names[entries[0][0]]||'JavaScript');
  return `<div class="variants"><div class="variant-options" role="group" aria-label="${t('코드 언어','Code language')}">${entries.map(([k],i)=>`<button type="button" data-language="${k}" aria-pressed="${i===0}">${names[k]}</button>`).join('')}</div>${entries.map(([k,v],i)=>`<div data-pane="${k}" ${i?'hidden':''}>${code(v,names[k])}</div>`).join('')}</div>`;
}


export function manual(path,lang,ctx,quick,write,rev){
  const {t,local,code}=ctx;
  const list=docs[lang];
  const index=list.findIndex(p=>p.path===path);
  const p=list[index];
  const scripts=[],deps=new Set();
  const md=text=>inline(text,local);
  const anchors=new Set();
  const ids=p?.sections.map((s,i)=>{
    let id=s.anchor||slug(s.h||'')||'part-'+(i+1);
    if(anchors.has(id))id+='-'+i;
    anchors.add(id);
    return id;
  });
  const pager=(doc,label)=>doc?`<a href="${local(doc.path)}"><small>${label} · ${doc.areaTitle}</small>${esc(doc.title)}</a>`:'';
  const notice=t('별도 모듈을 사용합니다. 공개 그리드 패키지에는 포함되지 않습니다.','This component is available separately from the public grid packages.');
  const sections=p?.sections.map((s,i)=>{
    const id=ids[i];
    const live=Boolean(s.height);
    const widget=s.widget||s.combined;
    const run=live?source(s,lang):null;
    if(live&&!widget){
      run.deps.forEach(ext=>deps.add(ext.file));
      scripts.push(`(() => {
const el = document.getElementById('example-${i}');
try {
${run.body}
el.dataset.ready = 'true';
} catch (error) {
  el.dataset.ready = 'false';
  el.textContent = error.message;
  console.error(error);
}
})();`);
    }
    const body=[
      s.h?`<h2 id="${id}">${esc(s.h)} <a class="hash" href="#${id}" aria-label="${t('문단 링크','Section link')}">#</a></h2>`:'',
      s.md?`<p>${md(s.md)}</p>`:'',
      s.table?`<div class="tablebox"><table><tbody>${s.table.map(row=>'<tr>'+row.map(c=>'<td>'+md(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'',
      s.terms?dictionary(s.terms,p,lang,ctx):'',
      s.files?'<div class="outline">'+['llms.txt','llms-full.txt','llms.json'].map(f=>`<a href="/${f}">${f}</a>`).join('')+'</div>':'',
      s.rules?'<ul>'+s.rules.map(r=>'<li>'+md(r)+'</li>').join('')+'</ul>':'',
      s.builder?builder(ctx):'',
      s.code?.includes('editorPlugins.ai(')&&p.id==='ed-ai'?`<p class="note">${t('여기서는 외부 AI 연결 없이 문단과 띄어쓰기를 정리하고 결과를 적용해 볼 수 있습니다.','Try reviewing and applying local formatting changes. This demo sends no text to an AI service.')}</p>`:'',
      (live||widget)?`<div class="example-frame"><div data-demo id="example-${i}" ${s.widget==='auto'?'class="grow"':`style="height:${s.height||s.widget}px"`}></div></div>`:'',
      s.combined?`<small>${t('위 예제는 확장 모듈도 사용합니다. 아래에서 실행 코드와 공개 패키지용 코드를 비교하세요.','This example includes additional modules. Compare the running code with the public package version below.')}</small>${code(s.combined)}`:'',
      live?`<small>${t('HTML 탭에는 공개 패키지용 샘플 데이터와 스크립트가 포함되어 있습니다.','The HTML tab includes sample data and scripts for the public packages.')}</small>`:'',
      s.example?code(s.example.replaceAll('studioEditor(', 'S.editor(')):'',
      s.code?snippets({[s.lang||'js']:run?.js??s.code,...(run?.variants??s.variants)},ctx):'',
      s.result?`<details><summary>${t('실행 결과','Result')}</summary>${code(JSON.stringify(s.result,null,2),'JSON')}</details>`:'',
    ].join('');
    return `<section class="chapter">${body}</section>`;
  }).join('');
  const menu=sidebar(list,path,ctx);
  const shortcuts=[['ed-getting-started','에디터','Editor'],['work-start','워크','Work'],['design','디자인','Design'],['examples','업무 예제','Examples'],['advanced','고급 가이드','Advanced guide'],['g-dictionary','낱말 사전','Visual dictionary'],['theme-builder','테마 만들기','Theme builder'],['api','전체 API','Full API']];
  const intro=`<header class="manual-header"><span>${t('개발자 문서','Documentation')} / ${list.length}${t('개 문서',' articles')}</span>
    <h1>${t('ggrid 문서','ggrid documentation')}</h1>
    <p>${t('설치부터 데이터 편집, 플러그인 개발까지 다룹니다. 글을 편집하고, 칸반 카드를 옮기고, 디자인 구성 요소도 직접 조작해 보세요.','Explore installation, editing and plugin development, then try the editor, work and design components in the embedded demos.')}</p>
    <div class="outline">${shortcuts.map(([id,ko,en])=>`<a href="${local(lookup.get(id))}">${t(ko,en)} →</a>`).join('')}</div></header>`;
  const contents=p?`<header class="manual-header"><span><a href="${local('grid/')}">${t('문서','Docs')}</a> / ${p.areaTitle} / ${esc(p.group)}</span>
    <h1>${esc(p.title)}</h1>
    <p>${md(p.lead)}</p>${p.separate?`<small>${notice}</small>`:''}</header>
    ${p.sections.filter(s=>s.h).length>1?`<nav class="outline" aria-label="${t('이 문서에서','On this page')}">${p.sections.map((s,i)=>s.h?`<a href="#${ids[i]}">${esc(s.h)}</a>`:'').join('')}</nav>`:''}
    ${sections}`:intro+quick;
  const html=`<div class="manual">${menu}<article>${contents}
    <nav class="pager">${pager(list[index-1],t('← 이전','← Previous'))}${pager(list[index+1],t('다음 →','Next →'))}</nav>
    </article></div>`;
  const file='assets/manual/'+lang+'-'+p?.id+'.js';
  if(scripts.length)write(file,`'use strict';\n`+scripts.join('\n'));
  const urls=['assets/manual.js',...Array.from(deps,d=>'cdn/'+d),...(scripts.length?[file]:[])];
  const extra=p?.sections.some(s=>s.widget||s.combined);
  const terms=p?.sections.some(s=>s.terms);
  const styles=[
    ...(extra||terms?[labPath('ui.css')]:[]), '/assets/manual.css',
    ...(terms?['/assets/terms.css']:[]),...(extra||terms?['/assets/widgets.css']:[]),
  ];
  const sources=urls.map(src=>'/'+src);
  if(extra)sources.push(labPath(group(p)+'.js'));
  const head=styles.map(path=>`<link rel="stylesheet" href="${path}?v=${rev}">`).join('')
    +sources.map(src=>`<script defer src="${src}?v=${rev}"></script>`).join('');
  return {html,head,article:p?.id,
    description:p?esc(p.areaTitle+' · '+p.title+' — '+(p.lead||p.group).replace(/[\x60*]/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')):''};
}
