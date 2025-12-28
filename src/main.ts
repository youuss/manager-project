import { createApp } from 'vue';
import TDesign from 'tdesign-vue-next';
import 'tdesign-vue-next/es/style/index.css';
import App from './App.vue';
import TrayPanel from './TrayPanel.vue';
import './style.css';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

const resolveRootComponent = () => {
  // 兼容浏览器直接 `pnpm dev` 打开时不存在 tauri runtime 的情况
  try {
    // 只在 Tauri 环境下才去读当前窗口 label
    if (typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__) {
      const label = getCurrentWebviewWindow().label;
      return label === 'tray_panel' ? TrayPanel : App;
    }
    return App;
  } catch {
    return App;
  }
};

createApp(resolveRootComponent()).use(TDesign).mount('#app');
