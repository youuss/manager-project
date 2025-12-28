<script setup lang="ts">
import { computed } from 'vue';
import dayjs from 'dayjs';
import type { Phase } from '../types';
import { PHASE_TYPE_SHORT_LABELS } from '../constants';
import { store } from '../store/data';

const props = defineProps<{
  phase: Phase;
  globalStartDate: string;
  reqName?: string; // For person view context
  verticalIndex?: number;
}>();

const emit = defineEmits<{
  (e: 'click', phase: Phase): void;
}>();

// Calculate position and width
const style = computed(() => {
  const start = dayjs(props.phase.startDate);
  const end = dayjs(props.phase.endDate);
  const globalStart = dayjs(props.globalStartDate);

  const diffStart = start.diff(globalStart, 'day');
  const duration = end.diff(start, 'day') + 1;
  const vIndex = props.verticalIndex || 0;

  // 当排期开始时间早于当前视窗起点时，会出现 left 为负数导致覆盖左侧名称列。
  // 按需求：一旦会重叠名称列，则直接不显示该排期块（不做裁剪）。
  if (diffStart < 0) {
    return { display: 'none' } as const;
  }

  return {
    left: `calc(${diffStart} * var(--day-width) + 2px)`,
    width: `calc(${duration} * var(--day-width) - 4px)`,
    backgroundColor: `var(--color-${props.phase.type.replace('_', '-')})`,
    top: `calc(5px + (${vIndex} * var(--row-height)))`,
  };
});

const label = computed(() => {
  return PHASE_TYPE_SHORT_LABELS[props.phase.type] || props.phase.type;
});

const tooltip = computed(() => {
  const staff = store.staffs.find((s) => s.account === props.phase.owner);
  const ownerLabel = staff
    ? `${staff.name}（${staff.account}）`
    : props.phase.owner;
  return `${props.reqName ? props.reqName + ' - ' : ''}${label.value}\n${
    props.phase.startDate
  } ~ ${props.phase.endDate}\n负责人: ${ownerLabel}`;
});
</script>

<template>
  <div
    class="task-block"
    :style="style"
    :title="tooltip"
    @click="$emit('click', phase)"
  >
    <div class="task-content">
      {{ label }}
    </div>
  </div>
</template>

<style scoped>
.task-block {
  position: absolute;
  /* top: 10px;  Moved to inline style */
  height: 30px;
  border-radius: 6px; /* Increased radius */
  cursor: pointer;
  /* box-shadow: 0 2px 4px rgba(0,0,0,0.2); Removed shadow for flatter look */
  overflow: hidden;
  transition: transform 0.1s;
  color: white;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  border: 2px solid white; /* Prominent white border */
  font-weight: 600; /* Bolder text */
}

.task-block:hover {
  transform: translateY(-2px);
  z-index: 10;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.3);
}

.task-content {
  padding: 0 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); /* Ensure text readability */
}
</style>
