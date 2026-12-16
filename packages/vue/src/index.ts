import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue';
import { Grid, type GridUIOptions, type ColumnDef, type GridEventName } from '@ggrid/grid';

const EVENTS: GridEventName[] = [
  'ready', 'rowsChanged', 'viewChanged', 'sortChanged', 'filterChanged', 'columnsChanged', 'columnResized',
  'columnMoved', 'selectionChanged', 'focusChanged', 'cellClick', 'cellDblClick', 'rowClick',
  'editStart', 'editCommit', 'editCancel', 'scroll',
];

/**
 * Vue 3 래퍼. `<GGrid :columns="cols" :rows="rows" @cell-click="..." />`.
 * 그리드는 Vue 반응성 밖에서 돈다 — rows 배열을 **통째로 바꿔** 넘겨야 갱신된다
 * (깊은 watch 로 10만 행을 지켜보면 그게 더 느리다).
 */
export const GGrid = defineComponent({
  name: 'GGrid',
  props: {
    columns: { type: Array as PropType<ColumnDef[]>, required: true },
    rows: { type: Array as PropType<any[]>, default: () => [] },
    options: { type: Object as PropType<Partial<GridUIOptions>>, default: () => ({}) },
    height: { type: [Number, String], default: 400 },
    theme: { type: String, default: undefined },
    loading: { type: Boolean, default: false },
    quickFilter: { type: String, default: undefined },
  },
  emits: EVENTS as unknown as string[],
  setup(props, { emit, expose }) {
    const host = ref<HTMLElement | null>(null);
    let grid: Grid | null = null;
    onMounted(() => {
      if (!host.value) return;
      grid = new Grid(host.value, { ...props.options, columns: props.columns, rows: props.rows, theme: props.theme ?? props.options.theme });
      for (const ev of EVENTS) grid.api.on(ev, (p: unknown) => emit(ev as string, p));
    });
    onBeforeUnmount(() => { grid?.destroy(); grid = null; });
    watch(() => props.rows, (r) => grid?.setRows(r));
    watch(() => props.columns, (c) => grid?.setColumns(c));
    watch(() => props.theme, (t) => { if (t) grid?.setTheme(t); });
    watch(() => props.loading, (l) => grid?.setLoading(l));
    watch(() => props.quickFilter, (q) => { if (q != null) grid?.api.setQuickFilter(q); });
    expose({ get grid() { return grid; }, get api() { return grid?.api ?? null; } });
    return () => h('div', { ref: host, style: { height: typeof props.height === 'number' ? `${props.height}px` : props.height } });
  },
});

export default GGrid;
export * from '@ggrid/grid';
