<script setup lang="ts">
import type { Phase } from '../types';
import TaskBlock from './TaskBlock.vue';
import dayjs from 'dayjs';

const props = defineProps<{
  label: string;
  phases: (Phase & { reqName?: string; verticalIndex?: number })[];
  startDate: string;
  endDate: string;
  heightMultiplier?: number;
}>();

const emit = defineEmits<{
  (e: 'task-click', phase: Phase): void;
}>();

// Determine grid width based on total days
const gridWidth = dayjs(props.endDate).diff(dayjs(props.startDate), 'day') + 1;
</script>

<template>
  <div
    class="gantt-row-container"
    :style="{ height: `calc(var(--row-height) * ${heightMultiplier || 1})` }"
  >
    <!-- Sidebar Label (Rendered outside in parent usually, but here for alignment if needed? No, separate) -->

    <div
      class="gantt-row"
      :style="{ width: `calc(var(--day-width) * ${gridWidth})` }"
    >
      <!-- Background Grid Pattern (Replaces individual grid cells) -->
      <div class="row-background"></div>

      <!-- Task Blocks -->
      <TaskBlock
        v-for="(phase, idx) in phases"
        :key="idx"
        :phase="phase"
        :req-name="phase.reqName"
        :vertical-index="phase.verticalIndex"
        :global-start-date="startDate"
        @click="$emit('task-click', phase)"
      />
    </div>
  </div>
</template>

<style scoped>
.gantt-row-container {
  display: flex;
  /* height: var(--row-height);  Overridden by inline style */
  transition: height 0.2s;
}

.gantt-row {
  position: relative;
  display: flex;
  height: 100%;
}

.row-background {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  /* Create vertical lines with repeating gradient */
  background-image: linear-gradient(
    90deg,
    transparent calc(100% - 1px),
    var(--color-table-grid) calc(100% - 1px)
  );
  background-size: var(--day-width) 100%;
  opacity: 0.3; /* Lower opacity for subtle grid */
  border-bottom: 0; /* 由外层 combined-row 负责行分隔线 */
  pointer-events: none;
}
</style>
