<script setup lang="ts">
import { ref, watch } from 'vue';
import GanttChart from './components/GanttChart.vue';
import { STORAGE_KEYS, THEME_MODES, type ThemeMode } from './constants';

const getInitialThemeMode = (): ThemeMode => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.THEME_MODE) as ThemeMode | null;
    return raw === THEME_MODES.LIGHT || raw === THEME_MODES.DARK ? raw : THEME_MODES.DARK;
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
      // TDesign 的主题 token 通过 theme-mode 驱动（见 tdesign-vue-next 的 css 变量定义）
      document.documentElement.setAttribute('theme-mode', mode);
    }
  },
  { immediate: true }
);

const toggleTheme = () => {
  themeMode.value = themeMode.value === THEME_MODES.DARK ? THEME_MODES.LIGHT : THEME_MODES.DARK;
};
</script>

<template>
  <GanttChart :theme-mode="themeMode" @toggle-theme="toggleTheme" />
</template>
