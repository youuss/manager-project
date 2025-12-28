<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import type { Phase } from '../types';
import { store } from '../store/data';
import { PHASE_TYPES, PHASE_TYPE_LABELS } from '../constants';

const props = defineProps<{
  isOpen: boolean;
  editingPhase: Phase | null;
  reqName?: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'save', phase: Phase): void;
  (e: 'delete'): void;
}>();

const formData = ref<Phase>({
  type: PHASE_TYPES.DEV,
  startDate: '',
  endDate: '',
  owner: '',
});

// Sync prop to form data
watch(
  () => props.editingPhase,
  (newVal) => {
    if (newVal) {
      formData.value = { ...newVal };
    }
  }
);

const save = () => {
  emit('save', { ...formData.value });
};

const typeLabel = computed(() => {
  return PHASE_TYPE_LABELS[formData.value.type] || formData.value.type;
});

const staffOptions = computed(() =>
  store.staffs.map((s) => ({
    label: s.account ? `${s.name}（${s.account}）` : s.name,
    value: s.account,
  }))
);

const handleOk = () => {
  save();
};

const handleCancel = () => {
  emit('close');
};

const handleDelete = () => {
  if (!props.editingPhase) return;
  const ok = window.confirm('确认删除该排期？');
  if (!ok) return;
  emit('delete');
};
</script>

<template>
  <t-dialog
    :visible="isOpen"
    header="编辑阶段信息"
    width="500px"
    :showOverlay="false"
    @close="handleCancel"
  >
    <div class="dialog-form">
      <div v-if="reqName" class="dialog-field">
        <div class="dialog-label">所属需求</div>
        <div class="dialog-value">
          <strong>{{ reqName }}</strong>
        </div>
      </div>

      <div class="dialog-field">
        <div class="dialog-label">阶段类型</div>
        <t-tag theme="primary" variant="light">{{ typeLabel }}</t-tag>
      </div>

      <div class="dialog-field">
        <div class="dialog-label">负责人</div>
        <t-select
          v-model="formData.owner"
          :options="staffOptions"
          placeholder="请选择负责人"
        />
      </div>

      <div class="dialog-row">
        <div class="dialog-field half">
          <div class="dialog-label">开始时间</div>
          <t-date-picker
            v-model="formData.startDate"
            value-type="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="请选择开始时间"
          />
        </div>
        <div class="dialog-field half">
          <div class="dialog-label">结束时间</div>
          <t-date-picker
            v-model="formData.endDate"
            value-type="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="请选择结束时间"
          />
        </div>
      </div>

      <div
        v-if="formData.type === PHASE_TYPES.DETAIL_REVIEW"
        class="dialog-field"
      >
        <div class="dialog-label">文档链接</div>
        <t-input v-model="formData.url" placeholder="http://..." />
      </div>
    </div>

    <template #footer>
      <div class="dialog-footer">
        <t-button
          theme="danger"
          variant="text"
          size="small"
          @click="handleDelete"
          >删除</t-button
        >
        <div class="dialog-footer-right">
          <t-button variant="outline" size="small" @click="handleCancel"
            >取消</t-button
          >
          <t-button theme="primary" size="small" @click="handleOk"
            >保存</t-button
          >
        </div>
      </div>
    </template>
  </t-dialog>
</template>

<style scoped>
.dialog-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dialog-row {
  display: flex;
  gap: 12px;
}

.dialog-field.half {
  flex: 1;
}

.dialog-label {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 6px;
}

.dialog-value {
  color: var(--color-text);
}

.dialog-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.dialog-footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
