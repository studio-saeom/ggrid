# ggrid

**JavaScript, React, Vue 3, Svelte에서 쓸 수 있는 TypeScript 데이터 그리드입니다.**

상품명 같은 기준 열을 고정하고 나머지 열을 정렬하거나 필터링하면서 값을 바로 수정할 수 있습니다. 화면 근처의 행과 열만 그리면서도 합계는 필터를 통과한 모든 행을 기준으로 계산합니다.

[홈페이지](https://grid.saeom.com/) · [전체 문서](https://grid.saeom.com/grid/) · [업무 예제](https://grid.saeom.com/grid/examples/) · [재고 데모](https://grid.saeom.com/demo/) · [100만 행 테스트](https://grid.saeom.com/demo/performance/) · [플레이그라운드](https://grid.saeom.com/playground/) · [API](https://grid.saeom.com/api-reference/) · [다운로드](https://grid.saeom.com/download/) · [English](README.md)

[![상품명과 품목 코드, 최근 14일 판매량, 편집 가능한 재고 수량, 재고 상태와 합계가 표시된 그리드](docs/inventory.png)](https://grid.saeom.com/demo/)

## 빠른 시작

페이지에 바로 연결하려면 그리드를 생성하기 전에 다음 스크립트를 추가하세요.

```html
<script src="https://grid.saeom.com/cdn/ggrid.js"></script>
```

### 오프라인에서 사용하기

[ggrid.js](https://github.com/studio-saeom/ggrid/raw/refs/heads/main/downloads/ggrid.js)를 다운로드하고 같은 폴더에 아래 내용을 HTML 파일로 저장하세요. 그리드와 스타일이 JS 파일 하나에 들어 있어 별도 빌드 없이 브라우저에서 열 수 있습니다.

```html
<!doctype html>
<html lang="ko">
  <meta charset="utf-8">
  <title>재고 현황</title>
  <div id="stock" style="height: 260px"></div>
  <script src="./ggrid.js"></script>
  <script>
    const grid = ggrid.createGrid('#stock', {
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

열 제목을 누르면 정렬되고, 수량을 두 번 클릭하면 편집할 수 있습니다. 처음 합계는 **144개**입니다. 변경한 값은 메모리의 행 객체에 반영됩니다. 서버에 저장하려면 `grid.api.on('editCommit', handler)`로 편집 이벤트를 받아 SKU를 기준으로 해당 행을 저장하세요.

스타일시트를 별도로 관리하려면 [ggrid.umd.js](downloads/ggrid.umd.js)와 [style.css](downloads/style.css)를 함께 사용하세요. CSV 기능은 [csv.umd.js](downloads/csv.umd.js)를 추가하면 됩니다.

## 예제 실행하기

브라우저에서 [재고 데모](https://grid.saeom.com/demo/)를 열면 설치 없이 실제 표를 편집할 수 있습니다. [플레이그라운드](https://grid.saeom.com/playground/)에서는 테마와 열 설정을 바꾸고 완성된 HTML을 복사할 수 있습니다. [사용 가이드](docs/guide.md)는 오프라인에서도 읽을 수 있습니다.

저장소를 내려받고 폴더 구조를 유지한 채 [재고 관리 예제](examples/inventory.html)를 브라우저에서 여세요. 설치나 로그인 없이 오프라인에서 실행할 수 있습니다.

1. **Seoul**을 검색합니다. 상품 세 개의 판매 가능 수량은 합계 **20개**입니다.
2. USB-C 허브의 **On hand** 열에서 **48**을 두 번 클릭하고 **80**을 입력한 다음 Enter를 누릅니다.
3. 재고 상태가 **In stock**으로 바뀌고 판매 가능 수량의 합계가 **52개**로 늘어납니다. **Export CSV**를 누르면 검색 결과 세 행을 파일로 저장합니다.

[가상 스크롤 예제](examples/large-data.html)에서 100만 행을 선택하고 **Last**를 누르면 마지막 행까지 이동합니다. 예제 데이터는 브라우저에서 생성합니다.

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

[전체 문서](https://grid.saeom.com/grid/)에서 [낱말 사전](https://grid.saeom.com/grid/g-dictionary/), [테마 만들기](https://grid.saeom.com/grid/theme-builder/), [고급 가이드](https://grid.saeom.com/grid/advanced/)를 볼 수 있습니다. [워크](https://grid.saeom.com/work/calendar/), [에디터](https://grid.saeom.com/editor/ed-getting-started/), [디자인](https://grid.saeom.com/design/d-dialog/) 예제는 문서에서 바로 실행됩니다. 이 저장소에 포함되지 않은 별도 모듈의 데모는 공식 사이트에서 불러오므로 인터넷 연결이 필요합니다.

`pnpm run build:site`로 [공식 사이트](https://grid.saeom.com/)의 한국어·영어 HTML을 `dist/`에 생성합니다. `pnpm run test:site`로 예제와 문서 링크를 확인할 수 있습니다.

## 라이선스

이 저장소의 소스와 브라우저 배포 파일에는 [MIT 라이선스](LICENSE)가 적용됩니다.
