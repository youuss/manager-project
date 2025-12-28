<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { STORAGE_KEYS, THEME_MODES, type ThemeMode } from './constants';
import { PHASE_TYPES } from './constants';
import { initStore, store } from './store/data';
import type { Requirement } from './types';
import { ChevronDownIcon } from 'tdesign-icons-vue-next';

const getInitialThemeMode = (): ThemeMode => {
  try {
    const raw = localStorage.getItem(
      STORAGE_KEYS.THEME_MODE
    ) as ThemeMode | null;
    return raw === THEME_MODES.LIGHT || raw === THEME_MODES.DARK
      ? raw
      : THEME_MODES.DARK;
  } catch {
    return THEME_MODES.DARK;
  }
};

const themeMode = ref<ThemeMode>(getInitialThemeMode());

watch(
  themeMode,
  (mode) => {
    localStorage.setItem(STORAGE_KEYS.THEME_MODE, mode);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', mode);
      document.documentElement.setAttribute('theme-mode', mode);
    }
  },
  { immediate: true }
);

const toggleTheme = () => {
  themeMode.value =
    themeMode.value === THEME_MODES.DARK ? THEME_MODES.LIGHT : THEME_MODES.DARK;
};

type ReqTag = 'biz' | 'tech';
const requirementTagFilter = ref<'all' | ReqTag>('all');
const tagFilterOpen = ref(false);
const TAG_LABELS: Record<'all' | ReqTag, string> = {
  all: '全部',
  biz: '业务',
  tech: '技术',
};

onMounted(() => {
  initStore();
  if (typeof document !== 'undefined') {
    document.documentElement.classList.add('is-tray-panel');
  }
});

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('is-tray-panel');
  }
});

const getWeekRange = () => {
  const now = dayjs();
  // dayjs().day(): 0(周日) ~ 6(周六)，这里按“周一为一周开始”
  const diffToMonday = (now.day() + 6) % 7;
  const start = now.subtract(diffToMonday, 'day').startOf('day');
  const end = start.add(6, 'day').endOf('day');
  return { start, end };
};

const weekRange = computed(() => getWeekRange());
const weekLabel = computed(() => {
  const { start, end } = weekRange.value;
  return `${start.format('MM/DD')} - ${end.format('MM/DD')}`;
});

const isDateInWeek = (dateStr: string) => {
  const d = dayjs(dateStr, 'YYYY-MM-DD');
  const { start, end } = weekRange.value;
  return !d.isBefore(start, 'day') && !d.isAfter(end, 'day');
};

const isRangeOverlapWeek = (startDate: string, endDate: string) => {
  const s = dayjs(startDate, 'YYYY-MM-DD');
  const e = dayjs(endDate, 'YYYY-MM-DD');
  const { start, end } = weekRange.value;
  return !e.isBefore(start, 'day') && !s.isAfter(end, 'day');
};

// 需求按 id 去重（兼容历史数据可能存在重复 requirement 的情况）
// 同 id 的 phases 会合并，并按字段去重，避免重复 phase 影响统计口径。
const uniqueRequirements = computed<Requirement[]>(() => {
  const map = new Map<string, Requirement>();

  for (const req of store.requirements) {
    if (!req?.id) continue;

    const existing = map.get(req.id);
    if (!existing) {
      map.set(req.id, {
        ...req,
        phases: Array.isArray(req.phases) ? [...req.phases] : [],
      });
      continue;
    }

    const mergedName = existing.name?.trim() ? existing.name : req.name;
    // tag：优先保留已有；若已有但为空则用新值；若冲突则不覆盖（保持口径一致）
    const mergedTag = (existing.tag ?? req.tag) as Requirement['tag'];
    const mergedPhases = [
      ...(Array.isArray(existing.phases) ? existing.phases : []),
      ...(Array.isArray(req.phases) ? req.phases : []),
    ];

    const seen = new Set<string>();
    const dedupedPhases = mergedPhases.filter((p) => {
      const key = `${p.type}|${p.startDate}|${p.endDate}|${p.owner ?? ''}|${
        p.url ?? ''
      }`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    map.set(req.id, {
      ...existing,
      name: mergedName,
      tag: mergedTag,
      phases: dedupedPhases,
    });
  }

  return Array.from(map.values());
});

const filteredRequirements = computed(() => {
  const t = requirementTagFilter.value;
  if (t === 'all') return uniqueRequirements.value;
  return uniqueRequirements.value.filter((r) => r.tag === t);
});

const admittedCount = computed(() => {
  return filteredRequirements.value.filter((req) =>
    req.phases.some(
      (p) => p.type === PHASE_TYPES.DETAIL_REVIEW && isDateInWeek(p.startDate)
    )
  ).length;
});

// 开发 + 联调：只按“需求”去重计数（任一阶段与本周有交集则计入）
const devIntegrationCount = computed(() => {
  return filteredRequirements.value.filter((req) =>
    req.phases.some(
      (p) =>
        (p.type === PHASE_TYPES.DEV || p.type === PHASE_TYPES.INTEGRATION) &&
        isRangeOverlapWeek(p.startDate, p.endDate)
    )
  ).length;
});

const releaseCount = computed(() => {
  return filteredRequirements.value.filter((req) =>
    req.phases.some(
      (p) =>
        p.type === PHASE_TYPES.RELEASE &&
        isRangeOverlapWeek(p.startDate, p.endDate)
    )
  ).length;
});
</script>

<template>
  <div class="tray-panel-root">
    <div class="glass">
      <div class="panel-header">
        <div class="title">本周统计</div>
        <div class="sub">{{ weekLabel }}</div>
        <div class="header-actions">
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
            <t-button class="tag-filter-trigger" size="small" variant="outline">
              <span class="tag-filter-trigger-content">
                <span class="tag-filter-trigger-label"
                  >标签：{{ TAG_LABELS[requirementTagFilter] }}</span
                >
                <ChevronDownIcon class="tag-filter-trigger-caret" />
              </span>
            </t-button>
          </t-popup>
          <t-button
            class="theme-toggle-btn"
            size="small"
            variant="text"
            @click="toggleTheme"
          >
            {{ themeMode === THEME_MODES.DARK ? '浅色' : '深色' }}
          </t-button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">需求准入</div>
          <div class="stat-value">{{ admittedCount }}</div>
          <div class="stat-desc">口径：本周“需求细评”开始</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">开发 / 联调</div>
          <div class="stat-value">{{ devIntegrationCount }}</div>
          <div class="stat-desc">口径：开发/联调排期与本周有交集</div>
        </div>
        <div class="stat-card stat-card--full">
          <div class="stat-label">上线</div>
          <div class="stat-value">{{ releaseCount }}</div>
          <div class="stat-desc">口径：上线排期与本周有交集</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tray-panel-root {
  width: 100%;
  height: 100%;
  overflow: hidden;
  padding: 0;
  box-sizing: border-box;
  background: var(--glass-root);
  border-radius: 16px;
}

.glass {
  width: 100%;
  height: 100%;
  overflow: auto;
  border-radius: 16px;
  padding: 14px;
  box-sizing: border-box;
  -webkit-backdrop-filter: blur(var(--glass-blur))
    saturate(var(--glass-saturate));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
  position: relative;
  overflow: hidden;
  /* 解决圆角边缘锯齿/残影 */
  mask-image: radial-gradient(white, black);
  -webkit-mask-image: -webkit-radial-gradient(white, black);
}

.glass::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: var(--glass-specular),
    repeating-linear-gradient(
      0deg,
      rgba(255, 255, 255, 0.018) 0px,
      rgba(255, 255, 255, 0.018) 1px,
      rgba(0, 0, 0, 0.012) 2px,
      rgba(0, 0, 0, 0.012) 3px
    );
  opacity: 0.35;
  mix-blend-mode: normal;
}

.glass::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-radius: inherit;
  box-shadow: inset 0 1px 0 var(--glass-inner-highlight);
  opacity: 0.9;
}

/* 跟随你现有的 data-theme，做轻/暗两套半透明底色（用全局 glass token） */
:global(html[data-theme='dark']) .tray-panel-root .glass {
  background: var(--glass-surface-bg-strong);
}

:global(html[data-theme='light']) .tray-panel-root .glass {
  background: var(--glass-surface-bg-strong);
}

.panel-header {
  display: grid;
  grid-template-columns: 1fr auto;
  grid-template-rows: auto auto;
  column-gap: 10px;
  row-gap: 2px;
  align-items: center;
  margin-bottom: 12px;
}

.title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
}

.sub {
  grid-column: 1 / 2;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.header-actions {
  grid-column: 2 / 3;
  grid-row: 1 / 3;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 6px;
}

.tag-filter-trigger {
  justify-self: end;
}

/* Tag filter popup */
.tag-filter-popup {
  min-width: 120px;
  padding: 4px;
}

.tag-filter-item {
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

.tag-filter-trigger-content {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 96px;
}

.tag-filter-trigger-label {
  white-space: nowrap;
}

.tag-filter-trigger-caret {
  width: 14px;
  height: 14px;
  opacity: 0.8;
}

:deep(.tag-filter-overlay) {
  background: var(--color-header-bg);
  border: 1px solid var(--color-divider);
  border-radius: 12px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
  padding: 0;
}

.stats-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 12px;
}

.stat-card--full {
  grid-column: 1 / -1;
}

.stat-card {
  border: 1px solid var(--glass-border);
  border-radius: 10px;
  padding: 10px 12px;
  background: var(--tray-panel-card-bg, rgba(255, 255, 255, 0.18));
}

.stat-label {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.stat-value {
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
  margin-top: 6px;
}

.stat-desc {
  margin-top: 6px;
  font-size: 11px;
  color: var(--color-text-secondary);
  line-height: 1.2;
}
</style>
