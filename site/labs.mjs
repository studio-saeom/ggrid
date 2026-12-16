import { build } from 'esbuild';
import { resolve } from 'node:path';
// Some components mount their own grids. Keep these scoped defaults out of the library.
const demoShim={
  name:'demo-grid',
  setup(b) {
    b.onResolve({filter:/^@ggrid\/(core|grid)$/},a=>({path:a.path,namespace:'demo'}));
    b.onLoad({filter:/.*/,namespace:'demo'},()=>({
      contents:"module.exports={...window.ggrid,createGrid:(el,options)=>window.ggrid.createGrid(el,{theme:'dark',...options})}",
    }));
  },
};

// Only the documentation server builds the optional components from their source.
// A public checkout uses the same hosted examples and the public grid API.
const modules=process.env.GGRID_DOCS_MODULES;
export function labPath(file) {
  return (modules ? '' : 'https://grid.saeom.com') + '/assets/labs/' + file;
}
export function group(p) {
  if (p.area==='grid') return 'grid';
  if (p.area==='editor'||p.area==='start') return 'editor';
  if (p.area==='design') return 'design';
  if (p.id==='calendar'||p.id==='work-start') return 'calendar';
  if (['kanban','gantt','todo-calendar'].includes(p.id)) return 'boards';
  if (p.id==='workflow') return 'flow';
  return p.id;
}
const suitePlugins=new Set(['rowDrag','detail','chart','excel','format','sheet','pivot']);
const widgets={
  calendar:['calendar','createCalendar'],flow:['flow','createFlow'],chat:['chat','createChat'],
  importer:['importer','createImporter'],report:['report','createReport'],
  gantt:['timeline','createGantt'],kanban:['timeline','createKanban'],
  editor:['editor','createEditor'],toDataUrl:['editor','toDataUrl'],
};

// Keep the editor's review / replace flow usable with no external service or credentials.
function localAssistant() {
  return {
    storageKey:'ggrid-docs-local',
    defaults:{proxy:'demo:offline'},
    async send(prompt, text) {
      const node=document.createElement('div');
      const lines=text.split(/\n+/).map(line=>line.trim().replace(/\s+/g,' ')).filter(Boolean);
      for(const line of lines){
        const p=document.createElement('p');
        p.textContent=line.replaceAll('이번주','이번 주').replaceAll('다음주','다음 주')
          .replaceAll('한일','한 일').replaceAll('200만원','200만 원');
        node.append(p);
      }
      return node.innerHTML;
    }
  };
}

function entry(groupName,body) {
  const uses=new Set();
  let code=body.replace(/gworks\.plugins\.(\w+)/g,(_,name)=>{
    if(!suitePlugins.has(name)) throw Error('Unexpected plugin '+name);
    const path='@ggrid/enterprise-'+name.toLowerCase();
    uses.add(`import { ${name}Plugin } from '${path}';`);
    return name+'Plugin';
  });
  const locales=new Set();
  code=code.replaceAll('gworks.grid(', 'ggrid.createGrid(')
    .replaceAll('gworks.editorPlugins.ai()', 'gworks.editorPlugins.ai(localAssistant())')
    .replace(/gworks\.editorPlugins\.(\w+)/g,(_,name)=>{
      uses.add(`import { ${name}Plugin } from 'docs-editor';`);
      return name+'Plugin';
    }).replace(/gworks\.(\w+)/g,(_,name)=>{
      if(name==='ui') {
        uses.add("import * as ui from 'docs-ui';");
        locales.add('ui');
        return 'ui';
      }
      const [pkg,fn]=widgets[name];
      uses.add(`import { ${fn} } from 'docs-${pkg}';`);
      locales.add(pkg);
      return fn;
    });
  if(code.includes('studioEditor('))uses.add("import { editor as studioEditor } from 'docs-cell-editors';");
  for(const pkg of locales)uses.add(`import { setDefaultLocale as ${pkg}Locale } from 'docs-${pkg}';`);
  return [
    ...uses,
    "const lang=document.documentElement.lang;",
    "const ggrid=window.ggrid;",
    'ggrid.setDefaultLocale(lang);',
    ...Array.from(locales,pkg=>pkg+'Locale(lang);'),
    groupName==='editor'?localAssistant.toString():'',
    code,
  ].join('\n');
}

export async function buildLabs({docs,root,out,write,sample,toolbar,log}) {
  if(!modules)return;
  const pkg=dir=>resolve(modules,'packages',dir,'src/index.ts');
  const alias={
    'docs-cell-editors':resolve(modules,'packages/gworks/src/studio/edit.ts'),
    '@ggrid/plugin-csv':resolve(root,'packages/plugins/csv/src/index.ts'),
  };
  for(const name of ['ui',...Object.values(widgets).map(w=>w[0])])alias['docs-'+name]=pkg(name);
  for(const name of suitePlugins)alias['@ggrid/enterprise-'+name.toLowerCase()]=resolve(modules,'enterprise',name.toLowerCase(),'src/index.ts');
  const jobs=new Map();
  for (const [lang,pages] of Object.entries(docs)) for(const p of pages) {
    const key=group(p);
    p.sections.forEach((s,i)=>{
      if(!s.widget && !s.combined)return;
      const code=s.example || s.combined || s.code;
      const deps=code.match(/gworks\.plugins\.(\w+)/g)||[];
      for(const dep of deps) {
        const name=dep.split('.').at(-1);
        if(suitePlugins.has(name))continue;
        const slug=name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
        alias['docs-'+slug]=resolve(root,'packages/plugins',slug,'src/index.ts');
      }
      const scripts=jobs.get(key)||[];
      scripts.push(`if(lang==='${lang}' && document.body.dataset.article==='${p.id}') {
        const el=document.getElementById('example-${i}');
        try {
          ${code.includes('sample(')?sample[lang]:''}
          ${code}
          el.dataset.ready='true';
        } catch(error) {
          el.dataset.ready='false';
          el.textContent=error.message;
          console.error(error);
        }
      }`);
      jobs.set(key,scripts);
    });
  }
  await Promise.all(Array.from(jobs,async([key,jobs])=>{
    const imports=new Set();
    const body=jobs.join('\n').replace(/gworks\.plugins\.(\w+)/g,(match,name)=>{
      if(suitePlugins.has(name))return match;
      const slug=name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
      imports.add(`import { ${name}Plugin } from 'docs-${slug}';`);
      return name+'Plugin';
    });
    const contents=[...imports,toolbar.toString(),log.toString(),entry(key,body)].join('\n');
    const result=await build({
      stdin:{contents,resolveDir:root,sourcefile:'docs-'+key+'.js'},
      alias,bundle:true,format:'iife',target:'es2020',minify:true,write:false,
      legalComments:'none',plugins:[demoShim],metafile:true,
      banner:{js:'/* ggrid documentation demo. Includes separately licensed components. See /start/license/ */'},
    });
    for(const path of Object.keys(result.metafile.inputs)) {
      if(/\/studio\/(?!edit\.ts|data\.ts)|\/(team|admin|server)\//.test(path))throw Error('Non-demo input '+path);
    }
    write('assets/labs/'+key+'.js',result.outputFiles[0].contents);
  }));
  await build({stdin:{contents:"@import './style.css';@import './themes.css';",resolveDir:resolve(modules,'packages/ui/src'),loader:'css'},
    bundle:true,minify:true,outfile:resolve(out,'assets/labs/ui.css')});
}
