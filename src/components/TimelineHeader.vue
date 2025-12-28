<script setup lang="ts">
import { computed } from 'vue';
import dayjs from 'dayjs';

const props = defineProps<{
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  unit: 'day' | 'week';
}>();

const days = computed(() => {
  const start = dayjs(props.startDate);
  const end = dayjs(props.endDate);
  const diff = end.diff(start, 'day') + 1;

  const result = [];
  for (let i = 0; i < diff; i++) {
    result.push(start.add(i, 'day'));
  }
  return result;
});

const months = computed(() => {
  const ms: { label: string; days: number }[] = [];
  if (days.value.length === 0) return ms;

  let currentMonth = days.value[0]!.format('YYYY-MM');
  let count = 0;

  days.value.forEach((day) => {
    const m = day.format('YYYY-MM');
    if (m !== currentMonth) {
      ms.push({ label: currentMonth, days: count });
      currentMonth = m;
      count = 0;
    }
    count++;
  });
  ms.push({ label: currentMonth, days: count }); // Last month

  return ms;
});

const isWeekend = (date: dayjs.Dayjs) => {
  const d = date.day();
  return d === 0 || d === 6;
};

const showLabel = (day: dayjs.Dayjs) => {
  if (props.unit === 'day') return true;
  // In week mode, only show if it's Monday
  return day.day() === 1;
};

const getLabel = (day: dayjs.Dayjs) => {
  return day.date();
};
</script>

<template>
  <div class="timeline-header">
    <div class="months-row">
      <div
        v-for="m in months"
        :key="m.label"
        class="month-cell"
        :style="{ width: `calc(var(--day-width) * ${m.days})` }"
      >
        {{ m.label }}
      </div>
    </div>
    <div class="days-row">
      <div
        v-for="day in days"
        :key="day.toISOString()"
        class="day-cell"
        :class="{
          weekend: isWeekend(day),
          'week-start': unit === 'week' && day.day() === 1,
        }"
      >
        <span v-if="showLabel(day)">{{ getLabel(day) }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.timeline-header {
  position: sticky;
  top: 0;
  z-index: 20; /* Higher than task blocks */
  background: var(--color-header-bg);
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-secondary);
}

.months-row,
.days-row {
  display: flex;
}

.month-cell {
  height: 24px;
  line-height: 24px;
  text-align: center;
  /* border-right: 1px solid var(--color-border); Removed right border for cleaner look */
  border-bottom: 1px solid var(--color-border);
  font-weight: 600;
  font-size: 12px;
  overflow: hidden;
  color: var(--color-text);
  flex-shrink: 0;
}

.day-cell {
  width: var(--day-width);
  height: 24px;
  line-height: 24px;
  text-align: center;
  /* border-right: 1px solid var(--color-border); Removed right border for cleaner look */
  flex-shrink: 0;
  font-size: 11px;
  position: relative;
}

/* Add tick mark instead of full border for days */
.day-cell::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  height: 4px; /* Small tick at bottom */
  width: 1px;
  background-color: var(--color-table-grid);
}

.weekend {
  background-color: var(--color-table-weekend);
}

.week-start {
  border-left: 1px solid var(--color-border);
}
</style>
