<script setup lang="ts">
import { computed } from 'vue';
import { MessagePlugin } from 'tdesign-vue-next';
import { store } from '../../store/data';
import { initSettings, settings } from '../../store/settings';
import { appDb } from '../../utils/appDb';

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

initSettings();

const close = () => {
  innerVisible.value = false;
};

const handleSave = () => {
  // settings 已经 watch + 持久化，这里只是给用户反馈
  MessagePlugin.success('已保存');
  close();
};

const handleClearCache = async () => {
  const ok = window.confirm(
    '确认清除缓存？\n将清空 IndexedDB 中的需求/成员两张表。'
  );
  if (!ok) return;
  try {
    await Promise.all([appDb.setAllRequirements([]), appDb.setAllStaffs([])]);
    // 同步清空内存数据，避免 UI 残留
    store.requirements = [];
    store.staffs = [];
    MessagePlugin.success('缓存已清除');
    close();
  } catch (e) {
    console.error('Failed to clear cache', e);
    MessagePlugin.error('清除失败');
  }
};
</script>

<template>
  <t-drawer
    v-model:visible="innerVisible"
    header="设置"
    placement="right"
    size="360px"
    :showOverlay="false"
    @close="close"
  >
    <div class="settings-form">
      <div class="field">
        <div class="label">API 接口</div>
        <t-input
          v-model="settings.apiBaseUrl"
          placeholder="https://api.example.com"
        />
      </div>

      <div class="field">
        <div class="label">Token</div>
        <t-textarea
          v-model="settings.apiToken"
          placeholder="请输入 Token"
          :autosize="{ minRows: 3, maxRows: 6 }"
        />
      </div>
    </div>

    <template #footer>
      <div class="footer">
        <t-button theme="danger" variant="outline" @click="handleClearCache"
          >清除缓存</t-button
        >
        <div class="footer-actions">
          <t-button variant="outline" @click="close">取消</t-button>
          <t-button theme="primary" @click="handleSave">保存</t-button>
        </div>
      </div>
    </template>
  </t-drawer>
</template>

<style scoped>
.settings-form {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field {
  min-width: 0;
}

.label {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 6px;
  line-height: 1.2;
}

.settings-form :deep(.t-input),
.settings-form :deep(.t-textarea) {
  width: 100%;
}

.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
