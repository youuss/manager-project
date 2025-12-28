import { reactive, watch } from 'vue';
import type { AppSettings } from '../types';
import { STORAGE_KEYS } from '../constants';
import { kv } from '../utils/kv';

const STORAGE_KEY = STORAGE_KEYS.APP_SETTINGS;

export const settings = reactive<AppSettings>({
  apiBaseUrl: '',
  apiToken: '',
});

let inited = false;

function normalizeSettings(raw: unknown): AppSettings {
  const obj = raw && typeof raw === 'object' ? (raw as any) : {};
  const apiBaseUrl = typeof obj.apiBaseUrl === 'string' ? obj.apiBaseUrl : '';
  const apiToken = typeof obj.apiToken === 'string' ? obj.apiToken : '';
  return {
    apiBaseUrl: apiBaseUrl.trim(),
    apiToken: apiToken.trim(),
  };
}

export function initSettings() {
  if (inited) return;
  inited = true;

  void (async () => {
    const stored = await kv.get<unknown>(STORAGE_KEY);
    if (!stored) return;
    const s = normalizeSettings(stored);
    settings.apiBaseUrl = s.apiBaseUrl;
    settings.apiToken = s.apiToken;
  })();

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  watch(
    () => settings,
    (val) => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        const snapshot = JSON.parse(JSON.stringify(val)) as AppSettings;
        void kv.set(STORAGE_KEY, snapshot);
      }, 250);
    },
    { deep: true }
  );
}
