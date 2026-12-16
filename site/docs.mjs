function contents(links, title) {
  return `<aside><nav aria-label="${title}"><b>${title}</b>${links.map(([id,label])=>`<a href="#${id}">${label}</a>`).join('')}</nav></aside>`;
}
function table(headings, rows) {
  return `<div class="tablebox"><table><thead><tr>${headings.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(([name,desc])=>`<tr><td><code>${name}</code></td><td>${desc}</td></tr>`).join('')}</tbody></table></div>`;
}

export function guide({ t, domain, repo, code, nav }) {
  const topics = [['install',t('설치','Installation')],['first',t('첫 그리드','Your first grid')],['events',t('편집과 저장','Editing')],['csv',t('CSV 내보내기','CSV export')],['adapters',t('프레임워크','Frameworks')],['plugins',t('플러그인','Plugins')]];
  const h = i => `<h2 id="${topics[i][0]}">${topics[i][1]}</h2>`;
  const example = `<!doctype html>
<html lang="${t('ko','en')}">
<meta charset="utf-8">
<title>${t('재고 현황','Inventory')}</title>
<div id="stock" style="height: 300px"></div>
<script src="${domain}/cdn/ggrid.js"></script>
<script>
  const grid = ggrid.createGrid('#stock', {
    theme: 'dark', locale: ggrid.${t('ko','en')},
    getRowId: row => row.id,
    columns: [
      { field: 'name', header: '${t('상품','Product')}', flex: 1 },
      { field: 'stock', header: '${t('재고','Stock')}', type: 'number',
        editable: true, aggregate: 'sum' }
    ],
    rows: [
      { id: 1, name: 'USB-C hub', stock: 48 },
      { id: 2, name: 'Desk lamp', stock: 96 }
    ],
    totals: 'bottom'
  });
</script>
</html>`;
  const frameworks = [
    ['React','react',`import { GGrid } from '@ggrid/react';
import '@ggrid/grid/style.css';

export function Stock({ rows, columns }) {
  return <GGrid columns={columns} rows={rows} height={400} />;
}`,'JSX'],
    ['Vue 3','vue',`<script setup>
import { GGrid } from '@ggrid/vue';
import '@ggrid/grid/style.css';
defineProps(['rows', 'columns']);
</script>

<template>
  <GGrid :columns="columns" :rows="rows" :height="400" />
</template>`,'Vue'],
    ['Svelte','svelte',`<script>
  import { ggrid } from '@ggrid/svelte';
  import '@ggrid/grid/style.css';
  export let rows;
  export let columns;
</script>

<div use:ggrid={{ rows, columns }} style="height: 400px"></div>`,'Svelte'],
  ];
  const plugins = [
    ['csv','CSV 읽기 및 저장','Read and write CSV files'],
    ['filter-row','열별 필터 입력란','Filter each column'],
    ['row-group','행 그룹과 소계','Group rows and compute subtotals'],
    ['tree','계층 데이터 펼치기','Expand nested data'],
    ['pagination','페이지 이동','Page through data'],
    ['status-bar','행 수와 선택 현황','Report counts and selections'],
    ['edit-state','편집 내역 추적','Track pending edits'],
    ['print','현재 표 인쇄','Print the current grid'],
    ['summary','요약 행 계산','Compute summaries'],
    ['server','원격 데이터 블록 요청','Fetch data blocks on demand'],
  ];
  const links = topics.map(([id,label])=>`<a href="#${id}">${label}</a>`).join('');
  return `<h2>${t('빠른 시작','Quick start')}</h2><div class="outline">${links}</div>
    <p>${t('브라우저와 텍스트 편집기만 있으면 수량을 수정할 수 있는 재고표를 만들 수 있습니다.','Create an editable inventory table with a text editor and a browser.')}</p>
    ${h(0)}<p>${t('그리드와 스타일이 함께 들어 있는 파일입니다. 그리드를 생성하는 코드보다 먼저 불러오세요.','Load this file before creating the grid. It includes the default stylesheet.')}</p>
    ${code(`<script src="${domain}/cdn/ggrid.js"></script>`,'HTML')}
    <p>${t('스타일을 따로 불러오려면 아래 두 파일을 함께 사용하세요.','To load CSS separately, use this pair instead.')}</p>
    ${code(`<link rel="stylesheet" href="${domain}/cdn/style.css">
<script src="${domain}/cdn/ggrid.umd.js"></script>`,'HTML')}
    ${h(1)}<p>${t('아래 내용을 index.html로 저장하고 브라우저에서 여세요. 재고 48을 두 번 눌러 80으로 바꾼 다음 Enter를 누르면 합계가 144에서 176으로 바뀝니다.','Save this as index.html and open it in your browser. Double-click 48, enter 80 and press Enter. The total changes from 144 to 176.')}</p>
    ${code(example,'index.html')}<div id="tutorial"></div>
    ${h(2)}<p>${t('편집한 값은 메모리에 남습니다. 서버에 저장할 때는 정렬에 따라 바뀌는 위치 대신 고유한 행 ID를 보내세요. 아래 코드를 그리드 생성 뒤에 넣으면 변경 내역을 콘솔에서 확인할 수 있습니다.','Edits update the in-memory row. Use a stable row ID when saving changes to your server. Add this after setup to log changes in your console.')}</p>
    ${code(`const off = grid.api.on('editCommit', ({ row, cell, oldValue, newValue }) => {
  console.log(row.id, cell.columnId, oldValue, newValue);
});`)}
    <p>${t('화면을 닫을 때 off()로 구독을 해제하고 grid.destroy()로 정리합니다.','Call off() to unsubscribe and grid.destroy() to release the grid on unmount.')}</p>
    ${h(3)}<p>${t('그리드 파일 다음에 CSV 플러그인을 불러오세요. 내보낼 때 현재 필터가 적용됩니다.','Load the CSV plugin after the grid script. Export uses the current filtered view.')}</p>
    ${code(`<script src="${domain}/cdn/csv.umd.js"></script>
<button id="export">CSV</button>
<script>
  grid.use(ggridCsv.csvPlugin({ filename: 'stock', drop: false }));
  document.querySelector('#export').onclick = () => grid.api.exportCsv();
</script>`,'HTML')}
    ${h(4)}<p>${t('패키지 이름은 이 저장소의 pnpm 워크스페이스 기준입니다. Node.js 22 이상과 pnpm 9로 빌드한 뒤, 워크스페이스에 연결한 앱에서 해당 어댑터와 스타일을 가져오세요.','These imports refer to local pnpm workspace packages. Build with Node.js 22 or later and pnpm 9, then link the adapter and grid packages in your workspace app.')}</p>
    ${code(`git clone ${repo}.git
cd ggrid
pnpm install --frozen-lockfile
pnpm run build`,'Terminal')}
    ${frameworks.map(([name,id,source,kind])=>`<h3 id="${id}">${name}</h3>${code(source,kind)}`).join('')}
    ${h(5)}<p>${t('각 이름을 누르면 플러그인의 옵션과 구현을 볼 수 있습니다.','Open a plugin to inspect its options and implementation.')}</p>
    ${table([t('패키지','Package'),t('기능','Purpose')],plugins.map(([name,a,b])=>[`<a href="${repo}/blob/main/packages/plugins/${name}/src/index.ts">${name}</a>`,t(a,b)]))}
    <div class="under">${nav('api-reference/')} ${nav('playground/')}</div>`;
}
export function reference({ t, repo, code, nav }) {
  const groups = [
    ['options','그리드 옵션','Grid options',[
      ['columns','열 정의 배열입니다. 각 열에 field 또는 id를 지정합니다.','Column definitions with a field or id for each column.'],
      ['rows','표시할 데이터 객체 배열입니다.','Array of row objects.'],
      ['getRowId(row, index)','각 행을 구분할 고유한 문자열 또는 숫자를 반환합니다.','Return a unique string or number for each row.'],
      ['rowHeight','행 높이를 픽셀 단위로 지정합니다. 행별 계산 함수도 지원합니다.','Height in pixels or a function returning each row’s height.'],
      ['overscan','화면 밖에 미리 그릴 행 수입니다.','Number of extra rows to render beyond the viewport.'],
      ['selectionMode','none, cell, row, range 중 하나를 지정합니다.','Choose none, cell, row, or range.'],
      ['totals','합계 행의 위치를 top 또는 bottom으로 지정합니다.','Position the summary row at top or bottom.'],
      ['theme / locale','화면 테마 이름과 번역 객체를 설정합니다.','Theme name and locale overrides.'],
      ['plugins','플러그인 인스턴스 배열입니다.','Array of plugin instances.']]],
    ['columns','열 정의','Columns',[
      ['field / id','데이터 속성과 고유 열 이름을 지정합니다.','Data property and stable column identifier.'],
      ['header / width / flex','열 제목과 픽셀 너비 또는 가변 폭 비율을 지정합니다.','Column label, pixel width or flexible width weight.'],
      ['pinned','left 또는 right로 열을 고정합니다.','Pin to the left or right edge.'],
      ['editable','true로 설정하면 값을 수정할 수 있습니다.','Set true to allow editing.'],
      ['sortable / filterable','열별로 정렬과 필터를 켜고 끕니다.','Control sorting and filtering per column.'],
      ['valueGetter / valueSetter','값을 계산하거나 새 값을 행에 반영합니다.','Compute a value or write an edit to a row.'],
      ['renderer','셀 렌더러의 이름입니다. badge, progress, sparkline 등을 지원합니다.','Select a cell renderer such as badge, progress or sparkline.'],
      ['aggregate','합계나 평균을 구할 때 sum 또는 avg를 지정합니다.','Use sum or avg for a total or average.']]],
    ['grid','그리드 인스턴스','Grid instance',[
      ['grid.setRows(rows)','전체 데이터를 교체합니다.','Replace all rows.'],
      ['grid.setColumns(columns)','열 구성을 교체합니다.','Replace the column definitions.'],
      ['grid.scrollToRow(index, align)','0부터 시작하는 행 위치로 이동합니다. start, center, end, nearest를 지원합니다.','Scroll to a zero-based row with start, center, end or nearest alignment.'],
      ['grid.setLoading(boolean)','로딩 표시를 전환합니다.','Toggle the loading overlay.'],
      ['grid.setTheme(name)','테마를 변경합니다.','Change the theme.'],
      ['grid.use(plugin)','플러그인을 추가합니다.','Register a plugin.'],
      ['grid.destroy()','DOM과 이벤트 구독을 정리합니다.','Release DOM and event listeners.']]],
    ['api','데이터 API','Data API',[
      ['setSort(specs)','열 ID와 정렬 방향을 지정합니다.','Set column IDs and sort directions.'],
      ['setFilter(spec)','열 하나에 필터를 적용합니다.','Set a filter on one column.'],
      ['setQuickFilter(text)','전체 검색어를 바꿉니다.','Update the search text.'],
      ['clearFilters()','검색어와 필터를 지웁니다.','Remove filters and search text.'],
      ['undo() / redo()','편집을 취소하거나 복원합니다.','Undo or redo edits.'],
      ['selectAll() / clearSelection()','모든 행을 선택하거나 선택을 해제합니다.','Select all rows or clear the selection.'],
      ['on(name, handler)','이벤트를 구독하고 해제 함수를 반환합니다.','Subscribe to an event and receive an unsubscribe function.']]],
    ['events','이벤트','Events',[
      ['editCommit','편집이 끝난 셀과 행, 이전 값, 변경 값을 전달합니다.','Reports the edited cell, row, old value and new value.'],
      ['viewChanged','화면에 표시되는 행 목록이 바뀔 때 발생합니다.','Fires when the displayed rows change.'],
      ['sortChanged / filterChanged','정렬 또는 필터 변경을 알립니다.','Reports sort or filter changes.'],
      ['selectionChanged','선택 범위가 바뀔 때 발생합니다.','Fires on selection changes.']]]
  ];
  return `<div class="docs">${contents(groups.map(([id,a,b])=>[id,t(a,b)]),'API')}<article><h1>${t('API 레퍼런스','API reference')}</h1>
    <p>${t('createGrid가 반환한 객체를 grid로 두고, 데이터와 이벤트에는 grid.api로 접근합니다.','Use the grid returned by createGrid for rendering and grid.api for data and events.')}</p>
    ${groups.map(([id,a,b,rows])=>`<h2 id="${id}">${t(a,b)}</h2>${table([t('이름','Name'),t('설명','Description')],rows.map(([n,ko,en])=>[n,t(ko,en)]))}${id==='api'?code(`grid.api.setSort([{ columnId: 'stock', dir: 'desc' }]);
grid.api.setFilter({ columnId: 'stock', op: 'gte', value: 50 });
grid.api.clearFilters();`):''}`).join('')}
    <div class="under"><a href="${repo}/blob/main/packages/core/src/types.ts">${t('전체 타입 정의','Full type definitions')}</a>${nav('grid/')}</div></article></div>`;
}
export function download({ t, files, version, domain, icon, code, repo }) {
  const labels = [t('스타일 포함 단독 파일','Standalone grid with styles'),t('스타일을 분리한 그리드','Grid without styles'),t('분리형 그리드용 스타일','Styles for the separate build'),t('CSV 가져오기와 저장','CSV import and export')];
  return `<article class="downloads"><h1>${t('다운로드','Downloads')}</h1><p>ggrid v${version} · MIT License</p>
  <p>${t('파일 하나로 시작하려면 ggrid.js를 받으세요. 스타일을 따로 관리할 때는 ggrid.umd.js와 style.css를 함께 사용합니다.','Choose ggrid.js for a single file. To manage styles separately, use ggrid.umd.js with style.css.')}</p>
  <div class="filelist">${files.map((f,i)=>`<a href="/downloads/${f}" download="${f}"><code>${f}</code><span>${labels[i]}</span>${icon('down')}</a>`).join('')}</div>
  <h2>${t('웹 페이지에 직접 연결','Load from the web')}</h2>${code(`<script src="${domain}/cdn/ggrid.js"></script>`,'HTML')}
  <p>${t('위 주소는 최신 배포본을 가리킵니다. 특정 버전을 유지하려면 파일을 내려받아 직접 호스팅하세요.','The URL serves the current build. To freeze a version, download the files and serve your own copy.')}</p>
  <div class="under"><a href="/downloads/SHA256SUMS.txt">SHA-256</a><a href="/downloads/LICENSE.txt">MIT License</a><a href="${repo}/archive/refs/heads/main.zip">${t('소스 코드 ZIP','Source ZIP')} ${icon('down')}</a></div></article>`;
}
