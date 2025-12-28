<script setup lang="ts">
import { computed, ref } from 'vue';
import dayjs from 'dayjs';
import { MessagePlugin } from 'tdesign-vue-next';
import type { Phase } from '../../types';
import { store, addPhaseToRequirement } from '../../store/data';
import { PHASE_TYPES, PHASE_TYPE_OPTIONS } from '../../constants';

const props = defineProps<{
  visible: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void;
}>();

const innerVisible = computed({
  get: () => props.visible,
  set: (v: boolean) => emit('update:visible', v),
});

type AddPhaseForm = {
  reqId: string;
  type: Phase['type'];
  startDate: string;
  endDate: string;
  owner: string;
  url?: string;
};

const addPhaseForm = ref<AddPhaseForm>({
  reqId: '',
  type: PHASE_TYPES.DEV,
  startDate: '',
  endDate: '',
  owner: '',
  url: '',
});

const requirementOptions = computed(() => {
  return store.requirements.map((r) => ({ label: r.name, value: r.id }));
});

const staffOptions = computed(() => {
  return store.staffs.map((s) => ({
    label: s.account ? `${s.name}（${s.account}）` : s.name,
    value: s.account,
  }));
});

const phaseTypeOptions = PHASE_TYPE_OPTIONS.map((t) => ({
  label: t.label,
  value: t.value,
}));

const open = (reqId?: string) => {
  if (store.requirements.length === 0) {
    MessagePlugin.warning('请先新增需求');
    return;
  }
  if (store.staffs.length === 0) {
    MessagePlugin.warning('请先新增小组成员');
    return;
  }

  addPhaseForm.value = {
    reqId: reqId || store.requirements[0]!.id,
    type: PHASE_TYPES.DEV,
    startDate: '',
    endDate: '',
    owner: store.staffs[0]?.account || '',
    url: '',
  };
  innerVisible.value = true;
};

defineExpose({ open });

const handleConfirm = () => {
  const f = addPhaseForm.value;
  if (!f.reqId) return MessagePlugin.warning('请选择需求');
  if (!f.owner) return MessagePlugin.warning('请选择负责人');
  if (!f.startDate || !f.endDate)
    return MessagePlugin.warning('请选择开始/结束时间');
  if (dayjs(f.endDate).isBefore(dayjs(f.startDate)))
    return MessagePlugin.warning('结束时间不能早于开始时间');

  const ok = addPhaseToRequirement(f.reqId, {
    type: f.type,
    startDate: f.startDate,
    endDate: f.endDate,
    owner: f.owner,
    url: f.url?.trim() || undefined,
  });
  if (!ok) return MessagePlugin.error('新增排期失败（未找到需求）');

  MessagePlugin.success('已新增排期');
  innerVisible.value = false;
};

const handleClose = () => {
  innerVisible.value = false;
};
</script>

<template>
  <t-dialog
    v-model:visible="innerVisible"
    header="新增排期"
    width="520px"
    :showOverlay="false"
    :confirmBtn="{ content: '确定', theme: 'primary', size: 'small' }"
    :cancelBtn="{ content: '取消', variant: 'outline', size: 'small' }"
    @confirm="handleConfirm"
    @close="handleClose"
  >
    <div class="dialog-form">
      <div class="dialog-row">
        <div class="dialog-field half">
          <div class="dialog-label">需求</div>
          <t-select
            v-model="addPhaseForm.reqId"
            :options="requirementOptions"
            placeholder="请选择需求"
          />
        </div>
        <div class="dialog-field half">
          <div class="dialog-label">阶段类型</div>
          <t-select
            v-model="addPhaseForm.type"
            :options="phaseTypeOptions"
            placeholder="请选择阶段类型"
          />
        </div>
      </div>

      <div class="dialog-row">
        <div class="dialog-field half">
          <div class="dialog-label">负责人</div>
          <t-select
            v-model="addPhaseForm.owner"
            :options="staffOptions"
            placeholder="请选择负责人"
          />
        </div>
        <div class="dialog-field half">
          <div class="dialog-label">文档链接（可选）</div>
          <t-input v-model="addPhaseForm.url" placeholder="http://..." />
        </div>
      </div>

      <div class="dialog-row">
        <div class="dialog-field half">
          <div class="dialog-label">开始时间</div>
          <t-date-picker
            v-model="addPhaseForm.startDate"
            value-type="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="请选择开始时间"
          />
        </div>
        <div class="dialog-field half">
          <div class="dialog-label">结束时间</div>
          <t-date-picker
            v-model="addPhaseForm.endDate"
            value-type="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="请选择结束时间"
          />
        </div>
      </div>
    </div>
  </t-dialog>
</template>

<style scoped>
.dialog-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 2px 2px;
}

.dialog-row {
  display: flex;
  gap: 14px;
}

.dialog-field {
  min-width: 0;
}

.dialog-field.half {
  flex: 1;
}

.dialog-label {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 6px;
  line-height: 1.2;
}

.dialog-form :deep(.t-input),
.dialog-form :deep(.t-select),
.dialog-form :deep(.t-date-picker),
.dialog-form :deep(.t-date-picker__input),
.dialog-form :deep(.t-select__wrap) {
  width: 100%;
}
</style>
