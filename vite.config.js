import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    // NOTE: This repo uses `rolldown-vite`, which doesn't support Vite's 'modules' target.
    // Rolldown supports ES2015+; use 'esnext' for both web and Tauri builds.
    target: 'esnext',
    sourcemap: !!process.env.TAURI_DEBUG,
  },
});
