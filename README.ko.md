# ggrid

**셀을 편집하고, 열을 고정하고, 대용량 데이터를 탐색할 수 있는 TypeScript 데이터 그리드입니다.**

브라우저에서는 스크립트 하나로 시작할 수 있습니다. React, Vue 3, Svelte용 어댑터도 제공합니다. 그리드는 화면 주변의 행과 열만 렌더링하고, 합계는 필터를 통과한 모든 행으로 계산합니다.

[시작하기](#빠른-시작) · [실행 예제](#예제-실행하기) · [전체 문서](https://grid.saeom.com/grid/) · [플레이그라운드](https://grid.saeom.com/playground/) · [API](https://grid.saeom.com/api-reference/) · [다운로드](https://grid.saeom.com/download/) · [English](README.md)

[![재고 수량을 직접 수정할 수 있는 ggrid 다크 테마 데모 열기](docs/inventory-ko.png)](https://grid.saeom.com/demo/)

[재고 데모 열기](https://grid.saeom.com/demo/) · [100만 행 스크롤](https://grid.saeom.com/demo/performance/) · [업무 예제 7개](https://grid.saeom.com/grid/examples/)

## 빠른 시작

아래 내용을 `index.html`로 저장하고 브라우저에서 여세요. [ggrid.js](https://grid.saeom.com/downloads/ggrid.js)에 그리드와 기본 스타일이 들어 있습니다.

```html
<!doctype html>
<html lang="ko">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>재고 현황</title>
  <style>body { background: #0a0d14; color-scheme: dark; }</style>
  <div id="stock" style="height: 260px"></div>
  <script src="https://grid.saeom.com/cdn/ggrid.js"></script>
  <script>
    const grid = ggrid.createGrid('#stock', {
      theme: 'dark',
      locale: ggrid.ko,
      getRowId: row => row.sku,
      columns: [
        { field: 'product', header: '상품명', flex: 1 },
        { field: 'stock', header: '보유 수량', type: 'number',
          editable: true, aggregate: 'sum' }
      ],
      rows: [
        { sku: 'IO-215', product: 'USB-C 허브', stock: 48 },
        { sku: 'LT-508', product: '책상 조명', stock: 96 }
      ],
      totals: 'bottom'
    });
  </script>
</html>
```

수량 **48**을 두 번 클릭해 **80**으로 바꾸고 Enter를 누르세요. 합계가 **144 → 176**으로 바뀝니다. 새로고침하면 수정한 값이 초기화됩니다. 서버에 저장하려면 [편집 이벤트 처리](docs/guide.ko.md)를 참고하세요.

오프라인에서는 [ggrid.js](downloads/ggrid.js)를 HTML 옆에 두고 스크립트 경로를 `./ggrid.js`로 바꾸세요. 스타일을 따로 관리하려면 [style.css](downloads/style.css)와 [ggrid.umd.js](downloads/ggrid.umd.js)를 사용하세요. CSV 입출력은 그리드 뒤에 [csv.umd.js](downloads/csv.umd.js)를 불러오면 됩니다.

## 예제 실행하기

예제 이름은 실행 화면으로, HTML은 GitHub 소스로 연결됩니다. [저장소 ZIP](https://github.com/studio-saeom/ggrid/archive/refs/heads/main.zip)을 풀고 폴더 구조를 유지하면 네 예제 모두 설치 없이 오프라인에서 실행됩니다.

| 실행 예제 | 해볼 작업 | 소스 |
| --- | --- | --- |
| [셀 편집과 실행 취소](https://grid.saeom.com/examples/editing.html) | 시간을 2에서 6으로 변경한 뒤 정렬하고 Undo, Redo를 눌러 같은 작업이 바뀌는지 확인합니다. | [HTML](examples/editing.html) |
| [열 배치 저장과 복원](https://grid.saeom.com/examples/column-layout.html) | 열 너비와 순서를 바꾸고 Save layout → Compact view → Restore layout 순서로 확인합니다. | [HTML](examples/column-layout.html) |
| [재고 및 CSV](https://grid.saeom.com/examples/inventory.html) | Seoul을 검색하고 USB-C 허브 수량을 48에서 80으로 바꾸세요. 허브의 판매 가능 수량은 40개가 되고, 검색된 세 행의 합계는 20개에서 52개로 늘어납니다. 세 행을 CSV로 저장해 보세요. | [HTML](examples/inventory.html) |
| [가상 스크롤](https://grid.saeom.com/examples/large-data.html) | 100만 행을 선택하고 Last를 누르면 마지막 행으로 이동합니다. 데이터는 기기에서 생성됩니다. | [HTML](examples/large-data.html) |

## 문서에서 직접 해보기

공식 사이트에는 한국어와 영어로 각각 101개 문서가 있습니다. 아래 예제는 브라우저에서 바로 조작할 수 있습니다.

| 분야 | 가이드와 데모 |
| --- | --- |
| 그리드 | [편집기](https://grid.saeom.com/grid/editing/) · [트리](https://grid.saeom.com/grid/tree/) · [서버 데이터](https://grid.saeom.com/grid/server-side/) · [테마 만들기](https://grid.saeom.com/grid/theme-builder/) |
| 확장 기능 | [피벗](https://grid.saeom.com/grid/pivot/) · [스프레드시트](https://grid.saeom.com/grid/sheet/) · [차트](https://grid.saeom.com/grid/chart/) · [고급 가이드](https://grid.saeom.com/grid/advanced/) |
| 워크 | [달력](https://grid.saeom.com/work/calendar/) · [간트](https://grid.saeom.com/work/gantt/) · [칸반](https://grid.saeom.com/work/kanban/) · [리포트 빌더](https://grid.saeom.com/work/report/) |
| 에디터 | [문서 편집](https://grid.saeom.com/editor/ed-getting-started/) · [표](https://grid.saeom.com/editor/ed-table/) · [Markdown](https://grid.saeom.com/editor/ed-markdown/) |
| 디자인 | [버튼](https://grid.saeom.com/design/d-button/) · [입력](https://grid.saeom.com/design/d-input/) · [모달과 알림](https://grid.saeom.com/design/d-dialog/) |

이 저장소에는 MIT 라이선스의 그리드, 헤드리스 엔진, 프레임워크 어댑터와 아래 플러그인 10개가 포함됩니다. 확장 기능, 워크, 에디터, 디자인 예제는 공식 사이트에서 별도 모듈을 불러오므로 인터넷 연결이 필요합니다.

## 프레임워크

모든 어댑터가 같은 [열 정의](packages/core/src/types.ts)를 사용합니다. 앱에서 `@ggrid/grid/style.css`를 한 번 불러오고 그리드의 높이를 지정하세요. 아래 패키지 이름은 이 저장소의 pnpm 워크스페이스를 기준으로 합니다.

| 환경 | 패키지 | 사용 예 |
| --- | --- | --- |
| JavaScript / TypeScript | [`@ggrid/grid`](packages/grid) | `createGrid(element, { columns, rows })` |
| React | [`@ggrid/react`](packages/react) | `<GGrid columns={columns} rows={rows} />` |
| Vue 3 | [`@ggrid/vue`](packages/vue) | `<GGrid :columns="columns" :rows="rows" />` |
| Svelte | [`@ggrid/svelte`](packages/svelte) | `<div use:ggrid={{ columns, rows }} style="height: 400px"></div>` |

화면을 직접 구성하려면 [헤드리스 모드](packages/headless)를 사용하세요. [코어 엔진](packages/core)은 DOM 없이 동작합니다. [브라우저 렌더러](packages/grid/src/grid.ts)는 키보드 이동, 범위 선택, 복사와 붙여넣기, 실행 취소와 다시 실행을 지원합니다. [셀 렌더러](packages/grid/src/renderers.ts)로 추세선, 진행 막대, 상태 배지를 표시할 수 있습니다. [한국어와 영어](packages/core/src/locale.ts)가 기본으로 제공되며 `locale`로 번역을 직접 지정할 수 있습니다.

## 플러그인

| 용도 | 패키지 |
| --- | --- |
| 필요한 행만 불러오고 일정 크기로 나누어 캐시하기 | [서버 데이터](packages/plugins/server) · [페이지 이동](packages/plugins/pagination) |
| 관련 행을 묶고 소계 계산하기 | [행 그룹](packages/plugins/row-group) · [트리](packages/plugins/tree) · [요약](packages/plugins/summary) |
| 변경 사항 확인 및 현재 화면 공유하기 | [편집 추적](packages/plugins/edit-state) · [CSV](packages/plugins/csv) · [인쇄](packages/plugins/print) |
| 열별 필터와 상태 표시 | [필터 행](packages/plugins/filter-row) · [상태 표시줄](packages/plugins/status-bar) |

## 개발 및 테스트

Node.js 22 이상과 pnpm 9를 사용합니다. 빌드하면 각 패키지의 `dist/`와 브라우저용 [다운로드 파일](downloads)이 생성됩니다.

```sh
git clone https://github.com/studio-saeom/ggrid.git
cd ggrid
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox webkit
pnpm run verify
```

`pnpm run verify`는 타입 검사, 단위 테스트, 빌드, [브라우저 테스트](scripts/test-browsers.mjs)를 순서대로 실행합니다. Chromium, Firefox, WebKit에서 재고 수정과 CSV 저장을 확인하고 100만 행 중 첫 행, 중간 행, 마지막 행으로 이동합니다. 1280 × 860 화면에서 목표 행이 보이고 DOM에 생성된 행이 150개 미만인지 확인합니다.

### 문서 사이트 빌드

`pnpm run build:site`는 한국어·영어 문서를 `dist/`에 생성합니다. `pnpm run test:site`는 링크와 예제 화면을 확인합니다. [개발 가이드](docs/guide.ko.md)와 [낱말 사전](https://grid.saeom.com/grid/g-dictionary/)도 참고하세요.

## 라이선스

이 저장소의 소스와 브라우저 배포 파일에는 [MIT 라이선스](LICENSE)가 적용됩니다.
