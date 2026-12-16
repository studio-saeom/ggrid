# ggrid 사용 가이드

[빠른 시작](../README.ko.md#빠른-시작) · [실행 예제](../examples/) · [API 레퍼런스](https://grid.saeom.com/api-reference/) · [English](guide.md)

## 브라우저용 파일 선택

| 파일 | 용도 |
| --- | --- |
| [ggrid.js](../downloads/ggrid.js) | 그리드와 기본 스타일을 스크립트 하나로 불러옵니다. |
| [style.css](../downloads/style.css)와 [ggrid.umd.js](../downloads/ggrid.umd.js) | 스타일시트를 `link` 태그로 따로 불러올 때 사용합니다. |
| [csv.umd.js](../downloads/csv.umd.js) | CSV 입출력이 필요할 때 그리드 스크립트 뒤에 추가합니다. |

한 페이지에서는 그리드 빌드 한 종류만 사용하세요. 그리드는 부모 요소의 크기를 채우므로 컨테이너의 높이를 먼저 지정합니다.

## 수량 편집과 CSV 내보내기

`ggrid.js`와 `csv.umd.js`를 같은 폴더에 두고 아래 코드를 `index.html`로 저장해 여세요. 각 상품에는 고유한 SKU를 지정했습니다. 정렬로 행 위치가 달라져도 같은 상품을 찾을 수 있습니다.

```html
<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>재고 현황 내보내기</title>
<style>body { background: #0a0d14; color-scheme: dark; }</style>
<div id="products" style="height: 360px"></div>
<button id="export" type="button">검색 결과 내보내기</button>
<script src="./ggrid.js"></script>
<script src="./csv.umd.js"></script>
<script>
  const grid = ggrid.createGrid('#products', {
    theme: 'dark',
    locale: ggrid.ko,
    columns: [
      { field: 'sku', header: 'SKU', pinned: 'left', width: 130 },
      { field: 'item', header: '상품명', flex: 1 },
      { field: 'stock', header: '보유 수량', type: 'number', editable: true, aggregate: 'sum' }
    ],
    getRowId: row => row.sku,
    rows: [
      { sku: 'IO-215', item: 'USB-C 허브', stock: 48 },
      { sku: 'LT-508', item: '책상 조명', stock: 96 }
    ],
    totals: 'bottom',
    plugins: [ggridCsv.csvPlugin({ filename: 'products', drop: false })]
  });

  document.querySelector('#export').onclick = () => grid.api.exportCsv();
  const unsubscribe = grid.api.on('editCommit', ({ row, cell, oldValue, newValue }) => {
    console.log(row.sku, cell.columnId, oldValue, newValue);
  });
</script>
</html>
```

수량을 두 번 클릭하고 새 값을 입력한 뒤 Enter를 누르세요. 합계가 바뀌고 개발자 도구의 콘솔에 SKU, 열 ID, 이전 값과 새 값이 표시됩니다. **검색 결과 내보내기**를 누르면 현재 보이는 데이터를 CSV로 받습니다.

수정한 값은 메모리에 남아 있습니다. 새로고침 후에도 유지하려면 `editCommit` 이벤트에서 SKU와 변경된 필드를 앱의 저장 API로 보내세요. 화면을 닫을 때는 `unsubscribe()`로 이벤트 구독을 해제하고 `grid.destroy()`를 호출합니다.

## 화면 제어

위 예제를 연 브라우저의 콘솔에서 한 줄씩 실행해 보세요.

| 동작 | 호출 방법 |
| --- | --- |
| 보유 수량이 많은 순으로 정렬 | `grid.api.setSort([{ columnId: 'stock', dir: 'desc' }])` |
| 50개 이상만 표시 | `grid.api.setFilter({ columnId: 'stock', op: 'gte', value: 50 })` |
| 필터와 검색어 초기화 | `grid.api.clearFilters()` |
| 전체 열에서 ‘조명’ 검색 | `grid.api.setQuickFilter('조명')` |
| 실행 취소 또는 다시 실행 | `grid.api.undo()` 또는 `grid.api.redo()` |
| 열 배치 저장 후 헤더를 드래그해 순서 변경 | `const layout = grid.api.getColumnState()` |
| 저장한 열 배치 복원 | `grid.api.setColumnState(layout)` |
| 라이트 또는 다크 테마 적용 | `grid.setTheme('light')` 또는 `grid.setTheme('dark')` |
| 현재 보기를 CSV 문자열로 받기 | `grid.api.toCsv()` |
| 데이터 교체 | `grid.setRows([{ sku: 'KB-320', item: '키보드', stock: 12 }])` |
| 첫 번째 행으로 이동 | `grid.scrollToRow(0, 'start')` |

[정렬 후 실행 취소](https://grid.saeom.com/examples/editing.html)와 [열 배치 복원](https://grid.saeom.com/examples/column-layout.html) 예제는 버튼으로 같은 동작을 실행할 수 있습니다. 새로고침하면 예제가 초기화됩니다.

[열과 이벤트 타입](../packages/core/src/types.ts), [그리드 API](../packages/core/src/grid.ts), [브라우저 제어 코드](../packages/grid/src/grid.ts)를 참고하세요. [재고 예제 소스](../examples/inventory.html)에는 계산 열, 입력값 검증, 상태 배지, 스파크라인을 함께 적용했습니다.

## TypeScript 프로젝트에 연결하기

[개발 환경 설정](../README.ko.md#개발-및-테스트)에 따라 워크스페이스를 빌드하세요. 각 패키지의 `dist/`에 ESM, CommonJS, 타입 선언 파일이 생성됩니다. 브라우저 렌더러를 쓸 때 앱에서 `@ggrid/grid/style.css`를 한 번 불러오세요.

- [React](../packages/react/src/index.ts)에서는 `GGrid`에 `onEditCommit` 콜백을 전달합니다.
- [Vue 3](../packages/vue/src/index.ts)에서는 `@edit-commit`으로 변경을 받고 새 데이터를 넣을 때 행 배열을 교체합니다.
- [Svelte](../packages/svelte/src/index.ts)에서는 높이가 있는 컨테이너에 `ggrid` 액션을 적용합니다.
- 직접 화면을 구현하려면 [헤드리스 인스턴스](../packages/headless/src/index.ts)를 만들고 상태 변경을 구독합니다.
