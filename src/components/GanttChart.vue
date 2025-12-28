<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, h, nextTick } from 'vue';
import { useVirtualList } from '@vueuse/core';
import {
  AddIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DeleteIcon,
  DownloadIcon,
  EditIcon,
  MoonIcon,
  SettingIcon,
  SunnyIcon,
  UploadIcon,
  UserIcon,
  ViewListIcon,
} from 'tdesign-icons-vue-next';
import dayjs from 'dayjs';
import { MessagePlugin } from 'tdesign-vue-next';
import TimelineHeader from './TimelineHeader.vue';
import GanttRow from './GanttRow.vue';
import EditModal from './EditModal.vue';
import OpeateStaff from './operate/OpeateStaff.vue';
import OpeateRequirement from './operate/OpeateRequirement.vue';
import OpeatePhase from './operate/OpeatePhase.vue';
import OpeateSettings from './operate/OpeateSettings.vue';
import {
  store,
  initStore,
  exportData,
  importData,
  deletePhase,
  deleteRequirement,
  deleteStaff,
} from '../store/data';
import type { Phase } from '../types';
import {
  GANTT_UI,
  PHASE_TYPE_LABELS,
  PHASE_TYPE_OPTIONS,
  PHASE_TYPE_SHORT_LABELS,
  THEME_MODES,
  TIME_UNITS,
  VIEW_MODES,
  type ThemeMode,
} from '../constants';

const props = defineProps<{
  themeMode: ThemeMode;
}>();

const emit = defineEmits<{
  (e: 'toggle-theme'): void;
}>();

const icon = (comp: unknown) => () => h(comp as any);

// Init store
onMounted(() => {
  initStore();
  // Scroll to today on initial load
  setTimeout(scrollToToday, GANTT_UI.SCROLL_TO_TODAY_DELAY_MS);
});

const startDate = ref(dayjs().startOf('year').format('YYYY-MM-DD'));
const endDate = ref(dayjs().endOf('year').format('YYYY-MM-DD'));

// Zoom Handling
const zoomLevel = ref<(typeof TIME_UNITS)[keyof typeof TIME_UNITS]>(
  TIME_UNITS.DAY
);

const dayWidth = computed(() => {
  return zoomLevel.value === TIME_UNITS.DAY
    ? GANTT_UI.DAY_WIDTH_PX
    : GANTT_UI.WEEK_WIDTH_PX;
});

// View Mode: 'person' or 'requirement'
const viewMode = ref<(typeof VIEW_MODES)[keyof typeof VIEW_MODES]>(
  VIEW_MODES.PERSON
);

type ReqTag = 'biz' | 'tech';
const requirementTagFilter = ref<'all' | ReqTag>('all');
const TAG_LABELS: Record<'all' | ReqTag, string> = {
  all: '全部',
  biz: '业务',
  tech: '技术',
};
const tagFilterOpen = ref(false);

const filteredRequirements = computed(() => {
  const t = requirementTagFilter.value;
  if (t === 'all') return store.requirements;
  return store.requirements.filter((r) => r.tag === t);
});

interface RowData {
  id: string; // Unique row ID
  dataId: string; // Original data ID (e.g. staff name or req ID)
  label: string;
  reqTag?: ReqTag;
  phases: (Phase & {
    reqName?: string;
    reqId?: string;
    reqTag?: ReqTag;
    verticalIndex?: number;
  })[];
  height: number;
  type: 'group' | 'task';
  expanded?: boolean;
  level: number;
  parentId?: string;
}

// Layout Calculation Helper
const calculateLayout = (
  phases: (Phase & { reqName?: string; reqId?: string; reqTag?: ReqTag })[]
): {
  phases: (Phase & {
    reqName?: string;
    reqId?: string;
    reqTag?: ReqTag;
    verticalIndex: number;
  })[];
  height: number;
} => {
  if (phases.length === 0) return { phases: [], height: 1 };

  // Sort by start date
  const sorted = [...phases].sort((a, b) =>
    dayjs(a.startDate).diff(dayjs(b.startDate))
  );
  const result: (Phase & { reqName?: string; verticalIndex: number })[] = [];
  const levels: string[] = []; // Stores end date of the last task in each level

  sorted.forEach((phase) => {
    const start = dayjs(phase.startDate);
    let assignedLevel = -1;

    // Find first level where this phase fits
    for (let i = 0; i < levels.length; i++) {
      if (dayjs(levels[i]).isBefore(start)) {
        assignedLevel = i;
        break;
      }
    }

    if (assignedLevel === -1) {
      assignedLevel = levels.length;
      levels.push(phase.endDate);
    } else {
      levels[assignedLevel] = phase.endDate;
    }

    result.push({ ...phase, verticalIndex: assignedLevel });
  });

  return { phases: result, height: Math.max(1, levels.length) };
};

// Expand State
const expandedRows = ref<Set<string>>(new Set());

const toggleExpand = (rowId: string) => {
  if (expandedRows.value.has(rowId)) {
    expandedRows.value.delete(rowId);
  } else {
    expandedRows.value.add(rowId);
  }
};

const rows = computed<RowData[]>(() => {
  const finalRows: RowData[] = [];

  if (viewMode.value === VIEW_MODES.REQUIREMENT) {
    // Basic requirement view (flat for now, could also be hierarchical: Req -> Phases)
    filteredRequirements.value.forEach((req) => {
      // Just show flat reqs for now or group them?
      // User asked for "Person dimension" specifically.
      // Let's keep Requirement view simple as before: One row per requirement with all phases.
      const layout = calculateLayout(
        req.phases.map((p) => ({ ...p, reqName: req.name }))
      );
      finalRows.push({
        id: req.id,
        dataId: req.id,
        label: req.name,
        reqTag: req.tag as ReqTag | undefined,
        phases: layout.phases,
        height: layout.height,
        type: 'group', // Treat as group conceptually, but it's a leaf in this view
        level: 0,
      });
    });
  } else {
    // Person View - Hierarchical
    store.staffs.forEach((staff) => {
      const staffAcc = staff.account;
      // 1. Gather all phases for this staff
      const staffPhases: (Phase & {
        reqName?: string;
        reqId?: string;
        reqTag?: ReqTag;
      })[] = [];
      filteredRequirements.value.forEach((req) => {
        req.phases.forEach((phase) => {
          if (phase.owner === staffAcc) {
            staffPhases.push({
              ...phase,
              reqName: req.name,
              reqId: req.id,
              reqTag: req.tag as ReqTag | undefined,
            });
          }
        });
      });

      // 2. Create Group Row (Person Summary)
      // User said: "Person name row doesn't need to show schedule, only need to see task dimension"

      finalRows.push({
        id: `staff-${staffAcc}`,
        dataId: staffAcc,
        label: staff.name,
        // phases: summaryLayout.phases, // Show all tasks in summary row
        // If the user wants to see tasks only in task dimension (children), we should clear phases here
        // OR only show them if NOT expanded?
        // User said: "Person name row doesn't need to show schedule, only need to see task dimension"
        // So we pass empty phases to the group row.
        phases: [],
        height: 1, // Fixed height for group row since no tasks
        type: 'group',
        expanded: expandedRows.value.has(`staff-${staffAcc}`),
        level: 0,
      });

      // 3. Create Child Rows if expanded
      if (expandedRows.value.has(`staff-${staffAcc}`)) {
        // Group phases by requirement first
        const reqMap = new Map<
          string,
          {
            name: string;
            tag?: ReqTag;
            phases: (Phase & {
              reqName?: string;
              reqId?: string;
              reqTag?: ReqTag;
            })[];
          }
        >();

        staffPhases.forEach((phase) => {
          const key = phase.reqId || phase.reqName || 'unknown';
          if (!reqMap.has(key)) {
            reqMap.set(key, {
              name: phase.reqName || 'Unknown',
              tag: phase.reqTag,
              phases: [],
            });
          }
          reqMap.get(key)!.phases.push(phase);
        });

        // Sort requirements by earliest start date of any phase
        const reqKeys = Array.from(reqMap.keys()).sort((a, b) => {
          const phasesA = reqMap.get(a)!.phases;
          const phasesB = reqMap.get(b)!.phases;

          const getMinDate = (phases: (Phase & { reqName?: string })[]) => {
            if (phases.length === 0) return '9999-12-31';
            return phases.reduce((min, p) => {
              return dayjs(p.startDate).isBefore(dayjs(min))
                ? p.startDate
                : min;
            }, phases[0]?.startDate || '9999-12-31');
          };

          const minA = getMinDate(phasesA);
          const minB = getMinDate(phasesB);

          return dayjs(minA).diff(dayjs(minB));
        });

        reqKeys.forEach((reqKey) => {
          const entry = reqMap.get(reqKey)!;
          const phases = entry.phases;
          // Calculate layout for this single requirement row
          // Overlaps might happen if user assigned multiple parallel phases for same req (rare but possible)
          // Or if we just want to merge them visually on one line if they don't overlap.
          const layout = calculateLayout(phases);

          const rowId = `${staffAcc}-${reqKey}`;
          finalRows.push({
            id: rowId,
            dataId: rowId,
            label: entry.name, // Child label is Req Name
            reqTag: entry.tag,
            phases: layout.phases,
            height: layout.height,
            type: 'task',
            level: 1,
            parentId: `staff-${staffAcc}`,
          });
        });
      }
    });
  }

  return finalRows;
});

// Virtual Scroll Setup
const {
  list: visibleRows,
  containerProps,
  wrapperProps,
} = useVirtualList(rows, {
  itemHeight: (index) => {
    // Dynamic height based on row data
    const row = rows.value[index];
    if (!row) return 40;
    // Base height 40px * row.height
    return row.height * GANTT_UI.BASE_ROW_HEIGHT_PX;
  },
  overscan: GANTT_UI.VIRTUAL_OVERSCAN,
});

// 今日竖线：需要固定在“滚动视口”内（随 scrollTop 更新），否则只会在内容顶部出现
const bodyScrollTop = ref(0);
const bodyClientHeight = ref(0);

const refreshBodyViewport = () => {
  const el = containerProps.ref.value as HTMLElement | null;
  if (!el) return;
  bodyScrollTop.value = el.scrollTop;
  bodyClientHeight.value = el.clientHeight;
};

const fileInput = ref<HTMLInputElement | null>(null);

// Toolbar dropdown menus
const addMenuOpen = ref(false);
const dataMenuOpen = ref(false);
const addMenuEl = ref<HTMLElement | null>(null);
const dataMenuEl = ref<HTMLElement | null>(null);

const handleDocumentClick = (e: MouseEvent) => {
  const target = e.target as Node | null;
  if (!target) return;

  if (
    addMenuOpen.value &&
    addMenuEl.value &&
    !addMenuEl.value.contains(target)
  ) {
    addMenuOpen.value = false;
  }
  if (
    dataMenuOpen.value &&
    dataMenuEl.value &&
    !dataMenuEl.value.contains(target)
  ) {
    dataMenuOpen.value = false;
  }
};

onMounted(() => {
  document.addEventListener('click', handleDocumentClick);
  void nextTick(() => {
    refreshBodyViewport();
  });
});
onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick);
});

const handleFileUpload = async (event: Event) => {
  const target = event.target as HTMLInputElement;
  if (target.files && target.files[0]) {
    try {
      await importData(target.files[0]);
      MessagePlugin.success('数据导入成功');
    } catch (e) {
      MessagePlugin.error('数据格式错误');
      console.error(e);
    }
  }
};

// Settings drawer
const settingsOpen = ref(false);

const triggerFileUpload = () => {
  fileInput.value?.click();
};

// Modal Logic
const isModalOpen = ref(false);
const editingPhase = ref<Phase | null>(null);
const editingReqName = ref<string>('');
let originalPhaseRef: Phase | null = null;
let editingReqId: string | null = null;

const handleTaskClick = (phase: Phase) => {
  let found = false;
  for (const req of store.requirements) {
    const p = req.phases.find(
      (p) =>
        p.type === phase.type &&
        p.startDate === phase.startDate &&
        p.owner === phase.owner &&
        p.endDate === phase.endDate
    );
    if (p) {
      originalPhaseRef = p;
      editingReqId = req.id;
      editingReqName.value = req.name;
      editingPhase.value = p;
      isModalOpen.value = true;
      found = true;
      break;
    }
  }

  if (!found) {
    console.warn('Could not find original phase object');
  }
};

const handleSave = (updatedPhase: Phase) => {
  if (originalPhaseRef) {
    Object.assign(originalPhaseRef, updatedPhase);
    isModalOpen.value = false;
    originalPhaseRef = null;
    editingReqId = null;
  }
};

const handleDeletePhase = () => {
  if (!originalPhaseRef || !editingReqId) return;
  const ok = deletePhase(editingReqId, originalPhaseRef);
  if (ok) {
    isModalOpen.value = false;
    originalPhaseRef = null;
    editingReqId = null;
  } else {
    MessagePlugin.error('删除排期失败');
  }
};

// Add Interactions (Staff / Requirement / Phase schedule)
const isAddStaffOpen = ref(false);
const staffDialogMode = ref<'add' | 'edit'>('add');
const editingStaffAccount = ref('');

const isAddRequirementOpen = ref(false);
const requirementDialogMode = ref<'add' | 'edit'>('add');
const editingReq = ref<{ id: string; name: string }>({ id: '', name: '' });

const openAddStaffDialog = () => {
  staffDialogMode.value = 'add';
  editingStaffAccount.value = '';
  isAddStaffOpen.value = true;
};

const openEditStaffDialog = (name: string) => {
  staffDialogMode.value = 'edit';
  editingStaffAccount.value = name;
  isAddStaffOpen.value = true;
};

const openAddRequirementDialog = () => {
  requirementDialogMode.value = 'add';
  editingReq.value = { id: '', name: '' };
  isAddRequirementOpen.value = true;
};

const openEditRequirementDialog = (id: string, name: string) => {
  requirementDialogMode.value = 'edit';
  editingReq.value = { id, name };
  isAddRequirementOpen.value = true;
};

const handleDeleteStaffInline = (name: string) => {
  const staff = store.staffs.find((s) => s.account === name);
  const title = staff ? `${staff.name}（${staff.account}）` : name;
  const ok = window.confirm(
    `确认删除成员「${title}」？\n相关排期负责人将被置空。`
  );
  if (!ok) return;
  const done = deleteStaff(name);
  if (!done) return MessagePlugin.error('删除失败');
  MessagePlugin.success('已删除成员');
  expandedRows.value.delete(`staff-${name}`);
};

const handleDeleteRequirementInline = (id: string, name: string) => {
  const ok = window.confirm(
    `确认删除需求「${name}」？\n该需求下的所有排期将被删除。`
  );
  if (!ok) return;
  const done = deleteRequirement(id);
  if (!done) return MessagePlugin.error('删除失败');
  MessagePlugin.success('已删除需求');
};
const isAddPhaseOpen = ref(false);
const addPhaseDialogRef = ref<InstanceType<typeof OpeatePhase> | null>(null);
const openAddPhase = (reqId?: string) => addPhaseDialogRef.value?.open(reqId);

const handleAddMenuAction = (action: 'phase' | 'requirement' | 'staff') => {
  addMenuOpen.value = false;
  if (action === 'phase') return openAddPhase();
  if (action === 'requirement') return openAddRequirementDialog();
  openAddStaffDialog();
};

const handleDataMenuAction = (action: 'export' | 'import') => {
  dataMenuOpen.value = false;
  if (action === 'export') return exportData();
  triggerFileUpload();
};

const phaseLegendItems = computed(() => {
  return PHASE_TYPE_OPTIONS.map((opt) => {
    const type = opt.value;
    const cssVar = `--color-${type.replace('_', '-')}`;
    return {
      type,
      label: PHASE_TYPE_LABELS[type],
      short: PHASE_TYPE_SHORT_LABELS[type],
      colorVar: cssVar,
    };
  });
});

// Scroll to Today
// mainContainer removed as we use containerProps.ref
const todayLineLeft = computed(() => {
  const start = dayjs(startDate.value);
  const today = dayjs();
  const diff = today.diff(start, 'day');
  return `calc(${diff} * var(--day-width))`;
});

const scrollToToday = () => {
  // Note: With virtual scroll, mainContainer is inside the virtual scroller or IS the virtual scroller?
  // We need to scroll the horizontal container (timeline-wrapper or its parent)
  // AND we might need to scroll vertically if "today" implies finding a task today?
  // Usually "Today" button just scrolls horizontally to today's date column.
  // Our horizontal scroll is on `.gantt-main`.
  const container = containerProps.ref.value as HTMLElement | null;

  if (container) {
    const start = dayjs(startDate.value);
    const today = dayjs();
    const diff = today.diff(start, 'day');
    const scrollPos = diff * dayWidth.value - container.clientWidth / 2;
    container.scrollTo({ left: scrollPos, behavior: 'smooth' });
  }
};

// Scroll to specific date
const scrollToDate = (dateStr: string) => {
  const container = containerProps.ref.value as HTMLElement | null;
  if (container) {
    const start = dayjs(startDate.value);
    const target = dayjs(dateStr);
    const diff = target.diff(start, 'day');
    // Scroll to center the start date, or at least bring it into view.
    // Let's scroll to put it at 100px from left for context
    const scrollPos = diff * dayWidth.value - 100;
    container.scrollTo({ left: Math.max(0, scrollPos), behavior: 'smooth' });
  }
};

const handleTaskLabelClick = (row: RowData) => {
  // Only for child tasks (level > 0) or requirement view
  if (row.type === 'task' || viewMode.value === 'requirement') {
    // Find the earliest start date in this row
    if (row.phases && row.phases.length > 0) {
      const minDate = row.phases.reduce((min, p) => {
        return dayjs(p.startDate).isBefore(dayjs(min)) ? p.startDate : min;
      }, row.phases[0]?.startDate || '9999-12-31');
      scrollToDate(minDate);
    }
  }
};

// Sync Header Scroll
const headerContainer = ref<HTMLElement | null>(null);
const handleBodyScroll = (e: Event) => {
  const target = e.target as HTMLElement;
  if (headerContainer.value) {
    headerContainer.value.scrollLeft = target.scrollLeft;
  }
  bodyScrollTop.value = target.scrollTop;
  bodyClientHeight.value = target.clientHeight;
};

// Sync vertical scrolling
// Virtual scroll handles its own scrolling. We need to sync sidebar and main area.
// Strategy:
// 1. Both sidebar and main area use virtual scroll with SAME props (same height, etc).
// 2. Sync their scroll events.
// OR
// Use a single virtual scroller that contains a flex row: [SidebarItem, GanttRow]
// This is much easier for sync.
// Let's refactor layout to be:
// <VirtualScroller>
//    <div class="row-wrapper" style="display: flex">
//       <SidebarItem />
//       <GanttRow />
//    </div>
// </VirtualScroller>
//
// But we have a sticky header on top.
// And horizontal scroll on GanttRow.
// If we put GanttRow in a flex container, the horizontal scroll will be per row? No, we want one horizontal scrollbar for the whole chart.
//
// Existing layout:
// .gantt-body (flex)
//   .gantt-sidebar (overflow-y: hidden)
//   .gantt-main (overflow: auto) -> Horizontal scroll + Vertical scroll
//
// To use virtual scroll with this layout:
// We need the vertical scroll to be managed by ONE container.
// Usually the outer container.
//
// Refactored Layout for Virtual Scroll:
// .gantt-body (relative, overflow: hidden)
//   .virtual-scroll-container (absolute, inset: 0, overflow-y: auto) -> This is the `containerProps.ref`
//      .virtual-scroll-wrapper (min-height...) -> `wrapperProps.style`
//          v-for row in visibleRows:
//              .combined-row (flex)
//                  .sticky-sidebar-cell (position: sticky, left: 0) -> Acts as sidebar
//                  .gantt-row-content -> Scrollable content?
//
// Wait, if we use sticky sidebar cell, we need the container to scroll horizontally too?
// If the container scrolls horizontally, the sticky left will work.
//
// Let's try this approach:
// Main container has `overflow: auto` (both X and Y).
// Inside, we have the virtual list wrapper.
// Each item is a full row: [Sidebar Cell (Sticky Left)] + [Gantt Cells]
//
// Challenge: TimelineHeader needs to be sticky top.
//
// Let's update the template structure.
</script>

<template>
  <div class="gantt-container" :style="{ '--day-width': dayWidth + 'px' }">
    <div class="gantt-toolbar">
      <!-- Left: Brand & Search-like Interaction -->
      <div class="toolbar-left">
        <div class="brand-box">
          <div class="logo-icon">M</div>
        </div>
        <div class="action-bar">
          <t-tooltip content="Requirement View">
            <t-button
              variant="text"
              size="small"
              shape="square"
              :icon="icon(ViewListIcon)"
              :class="{ active: viewMode === VIEW_MODES.REQUIREMENT }"
              @click="viewMode = VIEW_MODES.REQUIREMENT"
            />
          </t-tooltip>
          <t-tooltip content="Person View">
            <t-button
              variant="text"
              size="small"
              shape="square"
              :icon="icon(UserIcon)"
              :class="{ active: viewMode === VIEW_MODES.PERSON }"
              @click="viewMode = VIEW_MODES.PERSON"
            />
          </t-tooltip>
          <div class="v-divider"></div>
          <div class="label-group">
            <span class="label-tiny">Zoom</span>
            <div class="input-group">
              <t-button
                variant="text"
                size="small"
                shape="square"
                :class="{ active: zoomLevel === TIME_UNITS.DAY }"
                @click="zoomLevel = TIME_UNITS.DAY"
              >
                D
              </t-button>
              <t-button
                variant="text"
                size="small"
                shape="square"
                :class="{ active: zoomLevel === TIME_UNITS.WEEK }"
                @click="zoomLevel = TIME_UNITS.WEEK"
              >
                W
              </t-button>
            </div>
          </div>
          <div class="v-divider"></div>
          <div class="label-group">
            <span class="label-tiny">标签</span>
            <t-popup
              v-model:visible="tagFilterOpen"
              trigger="click"
              placement="bottom-left"
              overlayClassName="tag-filter-overlay"
            >
              <template #content>
                <div class="tag-filter-popup" @click.stop>
                  <div
                    class="tag-filter-item"
                    :class="{ active: requirementTagFilter === 'all' }"
                    @click="
                      requirementTagFilter = 'all';
                      tagFilterOpen = false;
                    "
                  >
                    全部
                  </div>
                  <div
                    class="tag-filter-item"
                    :class="{ active: requirementTagFilter === 'biz' }"
                    @click="
                      requirementTagFilter = 'biz';
                      tagFilterOpen = false;
                    "
                  >
                    业务
                  </div>
                  <div
                    class="tag-filter-item"
                    :class="{ active: requirementTagFilter === 'tech' }"
                    @click="
                      requirementTagFilter = 'tech';
                      tagFilterOpen = false;
                    "
                  >
                    技术
                  </div>
                </div>
              </template>
              <t-button
                class="tag-filter-trigger"
                size="small"
                variant="outline"
              >
                <span class="dropdown-btn-content">
                  <span class="dropdown-btn-label">{{
                    TAG_LABELS[requirementTagFilter]
                  }}</span>
                  <component :is="ChevronDownIcon" class="dropdown-caret" />
                </span>
              </t-button>
            </t-popup>
          </div>
        </div>
      </div>

      <!-- Center: Title or Context -->
      <div class="toolbar-center">
        <h2>Project Roadmap</h2>
      </div>

      <!-- Right: Actions -->
      <div class="toolbar-right">
        <t-button
          variant="text"
          size="small"
          shape="square"
          :icon="icon(SettingIcon)"
          title="设置"
          @click="settingsOpen = true"
        />
        <t-button
          variant="text"
          size="small"
          :icon="
            icon(props.themeMode === THEME_MODES.DARK ? SunnyIcon : MoonIcon)
          "
          @click="emit('toggle-theme')"
        >
        </t-button>
        <t-button size="small" variant="outline" @click="scrollToToday"
          >Today</t-button
        >
        <t-popup placement="bottom-right" trigger="click">
          <template #content>
            <div class="phase-legend">
              <div class="legend-title">图例（颜色/字母含义）</div>
              <div class="legend-items">
                <div
                  v-for="item in phaseLegendItems"
                  :key="item.type"
                  class="legend-item"
                >
                  <div
                    class="legend-badge"
                    :style="{ backgroundColor: `var(${item.colorVar})` }"
                  >
                    {{ item.short }}
                  </div>
                  <div class="legend-letter">{{ item.short }}</div>
                  <div class="legend-sep">-</div>
                  <div class="legend-name">{{ item.label }}</div>
                </div>
              </div>
            </div>
          </template>
          <t-button size="small" variant="outline">图例</t-button>
        </t-popup>
        <div ref="addMenuEl" class="toolbar-dropdown">
          <t-button
            size="small"
            theme="primary"
            :icon="icon(AddIcon)"
            @click="addMenuOpen = !addMenuOpen"
          >
            <span class="dropdown-btn-content">
              <span class="dropdown-btn-label">新增</span>
              <component :is="ChevronDownIcon" class="dropdown-caret" />
            </span>
          </t-button>
          <div v-if="addMenuOpen" class="dropdown-menu">
            <div class="dropdown-item" @click="handleAddMenuAction('phase')">
              <component :is="AddIcon" class="dropdown-item-icon" />
              新增排期
            </div>
            <div
              class="dropdown-item"
              @click="handleAddMenuAction('requirement')"
            >
              <component :is="ViewListIcon" class="dropdown-item-icon" />
              新增需求
            </div>
            <div class="dropdown-item" @click="handleAddMenuAction('staff')">
              <component :is="UserIcon" class="dropdown-item-icon" />
              新增成员
            </div>
          </div>
        </div>
        <div class="v-divider"></div>
        <div ref="dataMenuEl" class="toolbar-dropdown">
          <t-button
            size="small"
            theme="primary"
            variant="outline"
            :icon="icon(DownloadIcon)"
            @click="dataMenuOpen = !dataMenuOpen"
          >
            <span class="dropdown-btn-content">
              <span class="dropdown-btn-label">数据</span>
              <component :is="ChevronDownIcon" class="dropdown-caret" />
            </span>
          </t-button>
          <div v-if="dataMenuOpen" class="dropdown-menu">
            <div class="dropdown-item" @click="handleDataMenuAction('export')">
              <component :is="DownloadIcon" class="dropdown-item-icon" />
              Export
            </div>
            <div class="dropdown-item" @click="handleDataMenuAction('import')">
              <component :is="UploadIcon" class="dropdown-item-icon" />
              Import
            </div>
          </div>
        </div>
        <input
          type="file"
          ref="fileInput"
          style="display: none"
          accept=".json"
          @change="handleFileUpload"
        />
      </div>
    </div>

    <div class="gantt-body">
      <!-- Header Area (Sticky Top, Synced Horizontal Scroll) -->
      <div class="header-container" ref="headerContainer">
        <div class="header-content-wrapper">
          <div class="sidebar-header sticky-left">
            <div class="col-name">
              {{
                viewMode === VIEW_MODES.REQUIREMENT ? 'Requirement' : 'Person'
              }}
            </div>
          </div>
          <TimelineHeader
            :start-date="startDate"
            :end-date="endDate"
            :unit="zoomLevel"
          />
          <!-- Note: today-line in header would only show top part. 
                  We need the line to span the body. 
                  So keep it in body, but we need to offset it by header height?
                  No, body is separate now. 
             -->
        </div>
      </div>

      <!-- Combined Virtual Scroll Container (Body) -->
      <!-- We assign ref="mainContainer" to this for X/Y scrolling controls -->
      <div
        class="virtual-scroller"
        v-bind="containerProps"
        @scroll="handleBodyScroll"
      >
        <!-- 今日竖线：必须放在 scroller 这一层，避免被 virtual-wrapper 的 translateY 影响导致滚动后消失 -->
        <div
          class="today-line-body"
          :style="{
            left: `calc(${todayLineLeft} + var(--sidebar-width))`,
            top: bodyScrollTop + 'px',
            height: bodyClientHeight + 'px',
          }"
        ></div>
        <div class="virtual-wrapper" v-bind="wrapperProps">
          <div
            v-for="item in visibleRows"
            :key="item.data.id"
            class="combined-row"
            :style="{ height: `calc(var(--row-height) * ${item.data.height})` }"
          >
            <!-- Sticky Sidebar Cell -->
            <div
              class="sidebar-cell sticky-left"
              :class="{
                'is-group': item.data.type === 'group',
                'is-child': item.data.level > 0,
              }"
            >
              <div class="col-name">
                <span
                  class="indent-spacer"
                  :style="{ width: item.data.level * 8 + 4 + 'px' }"
                ></span>
                <span class="toggle-slot">
                  <span
                    v-if="
                      viewMode === VIEW_MODES.PERSON &&
                      item.data.type === 'group'
                    "
                    class="toggle-btn"
                    @click.stop="toggleExpand(item.data.id)"
                  >
                    <component
                      :is="
                        item.data.expanded ? ChevronDownIcon : ChevronRightIcon
                      "
                    />
                  </span>
                </span>
                <span
                  :title="item.data.label"
                  class="label-text"
                  :class="{
                    clickable:
                      item.data.level > 0 ||
                      viewMode === VIEW_MODES.REQUIREMENT,
                  }"
                  @click="handleTaskLabelClick(item.data)"
                >
                  {{ item.data.label }}
                </span>
                <span
                  v-if="item.data.reqTag"
                  class="req-tag-badge"
                  :class="item.data.reqTag === 'biz' ? 'is-biz' : 'is-tech'"
                  :title="TAG_LABELS[item.data.reqTag]"
                >
                  {{ TAG_LABELS[item.data.reqTag] }}
                </span>
                <t-button
                  v-if="viewMode === VIEW_MODES.REQUIREMENT"
                  variant="text"
                  size="small"
                  shape="square"
                  class="inline-add-btn"
                  title="新增排期"
                  :icon="icon(AddIcon)"
                  @click.stop="openAddPhase(item.data.id)"
                />
                <span class="row-actions">
                  <t-button
                    v-if="viewMode === VIEW_MODES.REQUIREMENT"
                    variant="text"
                    size="small"
                    shape="square"
                    class="inline-op-btn"
                    title="编辑需求"
                    :icon="icon(EditIcon)"
                    @click.stop="
                      openEditRequirementDialog(item.data.id, item.data.label)
                    "
                  />
                  <t-button
                    v-if="viewMode === VIEW_MODES.REQUIREMENT"
                    variant="text"
                    size="small"
                    shape="square"
                    class="inline-op-btn danger"
                    title="删除需求"
                    :icon="icon(DeleteIcon)"
                    @click.stop="
                      handleDeleteRequirementInline(
                        item.data.id,
                        item.data.label
                      )
                    "
                  />
                  <t-button
                    v-if="
                      viewMode === VIEW_MODES.PERSON &&
                      item.data.type === 'group'
                    "
                    variant="text"
                    size="small"
                    shape="square"
                    class="inline-op-btn"
                    title="编辑成员"
                    :icon="icon(EditIcon)"
                    @click.stop="openEditStaffDialog(item.data.dataId)"
                  />
                  <t-button
                    v-if="
                      viewMode === VIEW_MODES.PERSON &&
                      item.data.type === 'group'
                    "
                    variant="text"
                    size="small"
                    shape="square"
                    class="inline-op-btn danger"
                    title="删除成员"
                    :icon="icon(DeleteIcon)"
                    @click.stop="handleDeleteStaffInline(item.data.dataId)"
                  />
                </span>
              </div>
            </div>

            <!-- Gantt Content -->
            <div class="gantt-content">
              <GanttRow
                :label="item.data.label"
                :phases="item.data.phases"
                :start-date="startDate"
                :end-date="endDate"
                :height-multiplier="item.data.height"
                @task-click="handleTaskClick"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <EditModal
      :is-open="isModalOpen"
      :editing-phase="editingPhase"
      :req-name="editingReqName"
      @close="isModalOpen = false"
      @save="handleSave"
      @delete="handleDeletePhase"
    />

    <OpeateStaff
      v-model:visible="isAddStaffOpen"
      :mode="staffDialogMode"
      :staff-account="editingStaffAccount"
      @changed="
        (p) => {
          if (p.action === 'deleted') expandedRows.delete(`staff-${p.name}`);
          if (p.action === 'renamed') {
            expandedRows.delete(`staff-${p.from}`);
          }
        }
      "
    />
    <OpeateRequirement
      v-model:visible="isAddRequirementOpen"
      :mode="requirementDialogMode"
      :req-id="editingReq.id"
      :req-name="editingReq.name"
    />
    <OpeatePhase ref="addPhaseDialogRef" v-model:visible="isAddPhaseOpen" />
    <OpeateSettings v-model:visible="settingsOpen" />
  </div>
</template>

<style scoped>
.gantt-toolbar {
  height: 64px;
  padding: 0 24px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background-color: var(--glass-surface-bg);
  /* Apple-style glass */
  border-bottom: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
  -webkit-backdrop-filter: blur(var(--glass-blur))
    saturate(var(--glass-saturate));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  position: relative;
  z-index: 1000;
  overflow: visible;
}

.toolbar-dropdown {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.toolbar-right {
  overflow: visible;
}

.dropdown-btn-content {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  line-height: 1;
}

.dropdown-btn-label {
  line-height: 1;
  white-space: nowrap;
}

.dropdown-caret {
  opacity: 0.75;
  width: 16px;
  height: 16px;
  display: block;
  transform: translateY(0.5px);
}

.dropdown-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  min-width: 160px;
  padding: 6px;
  border-radius: 10px;
  background: var(--color-header-bg);
  border: 1px solid var(--color-divider);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  z-index: 9999;
}

.dropdown-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
  user-select: none;
  color: var(--color-text);
  font-size: 13px;
  line-height: 1.2;
}

.dropdown-item:hover {
  background: var(--color-control-hover-bg);
}

/* Tag filter popup (used inside t-popup; do NOT use absolute positioning here) */
.tag-filter-popup {
  min-width: 110px;
  padding: 4px;
}

.tag-filter-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
  user-select: none;
  color: var(--color-text);
  font-size: 13px;
  line-height: 1.2;
}

.tag-filter-item:hover,
.tag-filter-item.active {
  background: var(--color-control-hover-bg);
}

.tag-filter-trigger {
  min-width: 72px;
}

.tag-filter-trigger .dropdown-btn-content {
  width: 100%;
  justify-content: space-between;
}

/* 让弹层边框/阴影只保留一层（由 overlay 容器负责） */
:deep(.tag-filter-overlay) {
  background: var(--color-header-bg);
  border: 1px solid var(--color-divider);
  border-radius: 12px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  padding: 0;
}

.dropdown-item-icon {
  width: 16px;
  height: 16px;
  opacity: 0.9;
  flex: 0 0 auto;
  display: block;
}

.req-tag-badge {
  margin-left: 8px;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1.2;
  border: 1px solid var(--color-divider);
  color: var(--color-text-secondary);
  white-space: nowrap;
  flex: 0 0 auto;
}

.req-tag-badge.is-biz {
  background: rgba(255, 193, 7, 0.14);
  border-color: rgba(255, 193, 7, 0.28);
  color: rgba(255, 193, 7, 0.95);
}

.req-tag-badge.is-tech {
  background: rgba(64, 158, 255, 0.14);
  border-color: rgba(64, 158, 255, 0.28);
  color: rgba(64, 158, 255, 0.95);
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.phase-legend {
  width: 260px;
  padding: 8px 12px;
}

.legend-title {
  font-weight: 600;
  margin-bottom: 8px;
  color: var(--color-text);
}

.legend-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.legend-item {
  display: grid;
  grid-template-columns: 24px 18px 10px 1fr;
  align-items: center;
  column-gap: 10px;
}

.legend-badge {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  color: white;
  border: 1px solid var(--color-divider);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  flex: 0 0 auto;
}

.legend-letter {
  color: var(--color-text);
  font-weight: 800;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.legend-sep {
  opacity: 0.6;
  text-align: center;
}

.legend-name {
  opacity: 0.95;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.inline-add-btn {
  margin-left: 6px;
  opacity: 0.7;
}

.inline-add-btn:hover {
  opacity: 1;
}

.row-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: 6px;
  opacity: 0;
  pointer-events: none;
  transform: translateX(4px);
  transition: opacity 0.12s ease, transform 0.12s ease;
}

/* 更隐蔽：仅在 hover / 键盘聚焦时显示操作 icon */
.sidebar-cell:hover .row-actions,
.sidebar-cell:focus-within .row-actions {
  opacity: 1;
  pointer-events: auto;
  transform: translateX(0);
}

.inline-op-btn {
  opacity: 0.45;
}

.inline-op-btn:hover {
  opacity: 1;
}

.inline-op-btn.danger {
  color: inherit;
}

.inline-op-btn.danger:hover {
  color: rgba(232, 61, 50, 0.95);
}

.toolbar-center h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text);
  letter-spacing: 0.5px;
  opacity: 0.9;
}

.brand-box {
  display: flex;
  align-items: center;
}

.logo-icon {
  width: 32px;
  height: 32px;
  background: var(--color-primary);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  color: white;
  font-size: 16px;
}

.action-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  background: transparent;
  padding: 0;
  border-radius: 0;
  border: none;
}

.action-bar .t-button {
  color: var(--color-text-secondary);
  border-radius: 4px;
  width: 32px;
  height: 32px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid transparent;
}

.action-bar .t-button:hover {
  color: var(--color-text);
  background: var(--color-control-hover-bg);
  border-color: var(--color-divider);
}

.action-bar .t-button.active {
  background: var(--color-control-active-bg);
  color: var(--color-primary);
  border-color: var(--color-primary);
  box-shadow: none; /* Flat style */
}

/* Specific styling for Day/Week text buttons to match "W 20" inputs style */
.action-bar .t-button.text-btn-style {
  font-size: 12px;
  font-weight: 600;
  width: auto;
  padding: 0 8px;
  background: var(--color-control-bg);
  border: 1px solid var(--color-border);
}
/* We don't have text-btn-style class yet, but we can target the D/W buttons via order or generic */

/* Update specific button targets if needed, or rely on active class */

.input-group {
  display: flex;
  gap: 2px;
}

.input-group .t-button {
  background: var(--color-control-bg);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  font-size: 11px;
  height: 24px;
  width: 24px;
  padding: 0;
  line-height: 22px;
}

.input-group .t-button:hover {
  border-color: var(--color-text-secondary);
}

.input-group .t-button.active {
  background: var(--color-control-active-bg);
  color: var(--color-primary);
  border-color: var(--color-primary);
}

.label-group {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: 8px;
}

.label-tiny {
  font-size: 11px;
  color: var(--color-text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  font-weight: 600;
}

.v-divider {
  width: 1px;
  height: 16px;
  background: var(--color-divider);
  margin: 0 4px;
}

/* Remove old styles */
/* .brand, .controls-center, .controls-right, .segmented-control, .view-selector */
.brand,
.controls-center,
.controls-right,
.segmented-control,
.view-selector {
  display: none;
}

/* Remove old manual styles for buttons/selects as we use AntD now */
/* Clean up old styles */
.controls,
.divider,
.btn-group,
button,
select,
label {
  display: initial; /* Reset generic overrides if any, but better to just remove the old blocks entirely */
}

/* Remove the generic 'button' and 'select' and 'label' styles that were conflicting */
/* .gantt-container button { ... } - we removed this block in favor of AntD */

.gantt-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.header-container {
  overflow: hidden;
  flex-shrink: 0;
  width: 100%;
  border-bottom: 1px solid var(--glass-border);
  z-index: 30;
  background: var(--glass-surface-bg);
  -webkit-backdrop-filter: blur(var(--glass-blur))
    saturate(var(--glass-saturate));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
}

.header-content-wrapper {
  display: flex;
  width: max-content;
  min-width: 100%;
}

.virtual-scroller {
  flex: 1;
  overflow: auto;
  position: relative;
  /* 空白区域也跟随表格底色（更贴合主题色） */
  background-color: var(--color-table-bg);
}

.header-row-wrapper {
  display: none;
}

.sidebar-header {
  width: var(--sidebar-width);
  flex-shrink: 0;
  background: var(--glass-surface-bg);
  border-right: 1px solid var(--glass-border);
  display: flex;
  align-items: center;
  padding-left: 12px;
  color: var(--color-text-secondary);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  z-index: 31;
  height: 49px; /* Align with timeline header content + border */
  -webkit-backdrop-filter: blur(var(--glass-blur))
    saturate(var(--glass-saturate));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
}

.sticky-left {
  position: sticky;
  left: 0;
  z-index: 100;
}

/* Ensure sticky left has background to cover scrolling content */
.sidebar-header.sticky-left {
  background: var(--glass-surface-bg);
  z-index: 40;
}

/* 侧栏（人员/需求名称列）必须盖住右侧排期块：发生重叠时“看不到排期块” */
.sidebar-cell.sticky-left {
  z-index: 100;
  /* 明确给背景，避免在某些主题/透明度下出现“块透出来” */
  background: var(--glass-surface-bg);
}

.combined-row {
  display: flex;
  width: max-content;
  min-width: 100%;
  border-bottom: 1px solid var(--color-border);
  box-sizing: border-box;
  transition: background-color 0.1s;
  background-color: var(--color-row-zebra-odd);
}

.combined-row:nth-child(even) {
  background-color: var(--color-row-zebra-even);
}

.combined-row:hover {
  background-color: var(--glass-surface-bg);
}

.sidebar-cell {
  width: var(--sidebar-width);
  flex-shrink: 0;
  background-color: inherit;
  border-right: 1px solid var(--color-border);
  display: flex;
  align-items: center;
  font-size: 13px;
  color: var(--color-text);
  transition: background-color 0.1s;
  /* 防止名称溢出到右侧时间轴区域，造成与排期块重叠 */
  overflow: hidden;
}

/* Group Row Style (Person) */
.sidebar-cell.is-group {
  background: var(--color-group-row-bg);
  font-weight: 600;
  color: var(--color-group-row-text);
}

/* Child Row Style (Task) */
.sidebar-cell.is-child {
  color: var(--color-text-secondary);
}
.sidebar-cell.is-child:hover {
  color: var(--color-text);
}

.col-name {
  flex: 1;
  padding: 0 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  height: 100%;
  display: flex;
  align-items: center;
  /* 关键：允许 flex 子项缩小，否则 ellipsis 不生效 */
  min-width: 0;
}

.indent-spacer {
  flex: 0 0 auto;
}

/* 固定 toggle 占位，避免组行/子行文本起始位置不一致 */
.toggle-slot {
  flex: 0 0 auto;
  width: 22px; /* 16px icon + 6px gap */
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

.toggle-slot .toggle-btn {
  margin-right: 0; /* 由 toggle-slot 统一控制间距 */
}

.gantt-content {
  flex: 1;
}

.toggle-btn {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-right: 6px;
  color: var(--color-text-secondary);
  font-size: 10px;
  transition: color 0.2s;
}

.toggle-btn:hover {
  color: var(--color-text);
}

.label-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  /* 关键：让文本承担剩余空间并可收缩，从而触发 ellipsis */
  flex: 1;
  min-width: 0;
}

.label-text.clickable {
  cursor: pointer;
  transition: color 0.2s;
}

.label-text.clickable:hover {
  color: var(--color-primary);
  text-decoration: underline;
}

/* Remove legacy styles that might conflict with AntD */
/* button { ... } select { ... } label { ... } blocks removed below */

.today-line-body {
  position: absolute;
  width: 2px;
  background-color: var(--color-primary);
  z-index: 5;
  pointer-events: none;
  opacity: 0.5;
}
</style>
