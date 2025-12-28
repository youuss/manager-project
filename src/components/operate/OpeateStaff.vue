<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { MessagePlugin } from 'tdesign-vue-next';
import {
  addStaff,
  deleteStaff,
  isValidStaffAccount,
  store,
  updateStaff,
} from '../../store/data';

const props = defineProps<{
  visible: boolean;
  mode?: 'add' | 'edit';
  staffAccount?: string;
}>();

const emit = defineEmits<{
  (e: 'update:visible', v: boolean): void;
  (
    e: 'changed',
    payload:
      | { action: 'renamed'; from: string; to: string }
      | { action: 'deleted'; name: string }
  ): void;
}>();

const innerVisible = computed({
  get: () => props.visible,
  set: (v: boolean) => emit('update:visible', v),
});

const nameInput = ref('');
const accountInput = ref('');

const mode = computed(() => props.mode ?? 'add');

watch(
  () => [props.visible, props.mode, props.staffAccount] as const,
  ([v]) => {
    if (!v) return;
    if (mode.value === 'edit') {
      const acc = props.staffAccount ?? '';
      const staff = store.staffs.find((s) => s.account === acc);
      nameInput.value = staff?.name ?? '';
      accountInput.value = staff?.account ?? '';
    } else {
      nameInput.value = '';
      accountInput.value = '';
    }
  },
  { immediate: true }
);

const handleConfirm = () => {
  const name = nameInput.value.trim();
  const acc = accountInput.value.trim();
  if (!name) return MessagePlugin.warning('姓名不能为空');
  if (!acc) return MessagePlugin.warning('账号必填');
  if (!isValidStaffAccount(acc)) {
    return MessagePlugin.warning(
      '账号格式不合法：3-32位，字母/数字开头，仅允许字母/数字/._-'
    );
  }

  if (mode.value === 'add') {
    if (store.staffs.some((s) => s.account === acc))
      return MessagePlugin.warning('账号已存在');
    const ok = addStaff(name, acc);
    if (!ok) {
      MessagePlugin.warning('新增失败，请检查账号格式/唯一性');
      return;
    }
    MessagePlugin.success('已新增成员');
    nameInput.value = '';
    accountInput.value = '';
    innerVisible.value = false;
    return;
  }

  const fromAcc = props.staffAccount ?? '';
  if (!fromAcc.trim()) return MessagePlugin.error('缺少成员账号');
  if (fromAcc.trim() !== acc && store.staffs.some((s) => s.account === acc))
    return MessagePlugin.warning('账号已存在');
  const ok = updateStaff(fromAcc, { name, account: acc });
  if (!ok) {
    MessagePlugin.warning('保存失败，请检查账号格式/唯一性');
    return;
  }
  MessagePlugin.success('已保存');
  emit('changed', { action: 'renamed', from: fromAcc, to: acc });
  innerVisible.value = false;
};

const handleDelete = () => {
  if (mode.value !== 'edit') return;
  const acc = (props.staffAccount ?? '').trim();
  if (!acc) return;
  const staff = store.staffs.find((s) => s.account === acc);
  const title = staff ? `${staff.name}（${staff.account}）` : acc;
  const ok = window.confirm(
    `确认删除成员「${title}」？\n相关排期负责人将被置空。`
  );
  if (!ok) return;
  const done = deleteStaff(acc);
  if (!done) {
    MessagePlugin.error('删除失败');
    return;
  }
  MessagePlugin.success('已删除成员');
  emit('changed', { action: 'deleted', name: acc });
  innerVisible.value = false;
};

const handleClose = () => {
  innerVisible.value = false;
};
</script>

<template>
  <t-dialog
    v-model:visible="innerVisible"
    :header="mode === 'add' ? '新增小组成员' : '编辑成员'"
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
        <div class="dialog-label">成员名称</div>
        <t-input v-model="nameInput" placeholder="请输入成员名称" />
      </div>
      <div class="dialog-field">
        <div class="dialog-label">账号（必填）</div>
        <t-input v-model="accountInput" placeholder="请输入账号" />
        <div class="dialog-hint">
          格式：3-32位，字母/数字开头，仅允许字母/数字/._-
        </div>
      </div>

      <div v-if="mode === 'edit'" class="danger-zone">
        <t-button
          theme="danger"
          variant="text"
          size="small"
          @click="handleDelete"
          >删除成员</t-button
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

.dialog-hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--color-text-secondary);
  opacity: 0.85;
  line-height: 1.2;
}

.danger-zone {
  display: flex;
  justify-content: flex-end;
  padding-top: 6px;
}
</style>
