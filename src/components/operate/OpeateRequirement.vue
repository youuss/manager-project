<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { MessagePlugin } from 'tdesign-vue-next';
import {
  addRequirement,
  deleteRequirement,
  renameRequirement,
  store,
} from '../../store/data';
import { PHASE_TYPES } from '../../constants';

const props = defineProps<{
  visible: boolean;
  mode?: 'add' | 'edit';
  reqId?: string;
  reqName?: string;
}>();

const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void;
  (
    e: 'changed',
    payload:
      | { action: 'renamed'; id: string; name: string }
      | { action: 'deleted'; id: string }
  ): void;
}>();

const innerVisible = computed({
  get: () => props.visible,
  set: (v: boolean) => emit('update:visible', v),
});

const nameInput = ref('');
const mode = computed(() => props.mode ?? 'add');
const ownerAccount = ref<string>('');

const staffOptions = computed(() => {
  return store.staffs.map((s) => ({
    label: `${s.name}（${s.account}）`,
    value: s.account,
  }));
});

watch(
  () => [props.visible, props.mode, props.reqName] as const,
  ([v]) => {
    if (!v) return;
    if (mode.value === 'edit') {
      nameInput.value = props.reqName ?? '';
      ownerAccount.value = '';
    } else {
      nameInput.value = '';
      ownerAccount.value = store.staffs[0]?.account || '';
    }
  },
  { immediate: true }
);

const handleConfirm = () => {
  if (mode.value === 'add') {
    const req = addRequirement(nameInput.value);
    if (!req) {
      MessagePlugin.warning('需求名称不能为空');
      return;
    }
    // 新增后自动插入“需求细评”排期（当天）
    const today = dayjs().format('YYYY-MM-DD');
    req.phases.push({
      type: PHASE_TYPES.DETAIL_REVIEW,
      startDate: today,
      endDate: today,
      owner: ownerAccount.value || '',
      url: undefined,
    });
    MessagePlugin.success('已新增需求');
    nameInput.value = '';
    ownerAccount.value = store.staffs[0]?.account || '';
    innerVisible.value = false;
    return;
  }

  const id = props.reqId ?? '';
  if (!id) return;
  const ok = renameRequirement(id, nameInput.value);
  if (!ok) {
    MessagePlugin.warning('需求名称不能为空');
    return;
  }
  MessagePlugin.success('已保存');
  emit('changed', { action: 'renamed', id, name: nameInput.value.trim() });
  innerVisible.value = false;
};

const handleDelete = () => {
  if (mode.value !== 'edit') return;
  const id = props.reqId ?? '';
  const name = (props.reqName ?? '').trim();
  if (!id) return;
  const ok = window.confirm(
    `确认删除需求「${name || id}」？\n该需求下的所有排期将被删除。`
  );
  if (!ok) return;
  const done = deleteRequirement(id);
  if (!done) {
    MessagePlugin.error('删除失败');
    return;
  }
  MessagePlugin.success('已删除需求');
  emit('changed', { action: 'deleted', id });
  innerVisible.value = false;
};

const handleClose = () => {
  innerVisible.value = false;
};
</script>

<template>
  <t-dialog
    v-model:visible="innerVisible"
    :header="mode === 'add' ? '新增需求' : '编辑需求'"
    width="420px"
    :showOverlay="false"
    :confirmBtn="{
      content: mode === 'add' ? '确定' : '保存',
      theme: 'primary',
      size: 'small',
    }"
    :cancelBtn="{ content: '取消', variant: 'outline', size: 'small' }"
    @confirm="handleConfirm"
    @close="handleClose"
  >
    <div class="dialog-form">
      <div class="dialog-field">
        <div class="dialog-label">需求名称</div>
        <t-input v-model="nameInput" placeholder="请输入需求名称" />
      </div>

      <div v-if="mode === 'add'" class="dialog-field">
        <div class="dialog-label">负责人</div>
        <t-select
          v-model="ownerAccount"
          :options="staffOptions"
          :disabled="staffOptions.length === 0"
          placeholder="请选择负责人（可选）"
        />
      </div>

      <div v-if="mode === 'edit'" class="danger-zone">
        <t-button
          theme="danger"
          variant="text"
          size="small"
          @click="handleDelete"
          >删除需求</t-button
        >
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

.dialog-field {
  min-width: 0;
}

.dialog-label {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 6px;
  line-height: 1.2;
}

.dialog-form :deep(.t-input) {
  width: 100%;
}

.dialog-form :deep(.t-select),
.dialog-form :deep(.t-select__wrap) {
  width: 100%;
}

.danger-zone {
  display: flex;
  justify-content: flex-end;
  padding-top: 6px;
}
</style>
