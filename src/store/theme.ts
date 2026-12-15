/**
 * @module store/theme
 * @description 全局明暗主题状态中心（Pinia 3 Setup Store）。
 *
 * 性能与行为约束：
 * 1. 仅在应用启动时（`main.ts`）注册唯一一次 `prefers-color-scheme` 监听，避免组件级重复绑定；
 * 2. 未手动切换前自动跟随系统明暗偏好；用户手动切换后持久化至 `localStorage`（仅非敏感 UI 偏好），不再被系统事件覆盖；
 * 3. 同步更新 `html[data-theme]`、`html.dark`（驱动 Element Plus 原生暗黑变量）与 `color-scheme`，变更前比对当前值避免无效 DOM 写入。
 */

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'vue3_template_theme_v1';

const getSystemTheme = (): ThemeMode => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const readPersistedTheme = (): ThemeMode | null => {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : null;
  } catch {
    return null;
  }
};

export const applyThemeToDom = (mode: ThemeMode): void => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (root.dataset.theme !== mode) {
    root.dataset.theme = mode;
  }
  const shouldBeDark = mode === 'dark';
  if (root.classList.contains('dark') !== shouldBeDark) {
    root.classList.toggle('dark', shouldBeDark);
  }
  if (root.style.colorScheme !== mode) {
    root.style.colorScheme = mode;
  }
};

export const useThemeStore = defineStore('theme', () => {
  const persisted = readPersistedTheme();
  const followSystem = ref<boolean>(persisted === null);
  const theme = ref<ThemeMode>(persisted ?? getSystemTheme());

  const isDark = computed(() => theme.value === 'dark');

  let mediaQuery: MediaQueryList | null = null;
  let mediaListener: ((event: MediaQueryListEvent) => void) | null = null;
  let initialized = false;

  const setTheme = (mode: ThemeMode, options: { persist?: boolean } = {}) => {
    const { persist = true } = options;
    theme.value = mode;
    applyThemeToDom(mode);

    if (persist) {
      followSystem.value = false;
      try {
        localStorage.setItem(THEME_STORAGE_KEY, mode);
      } catch {
        // 忽略隐私模式或配额受限异常
      }
    }
  };

  const initTheme = () => {
    applyThemeToDom(theme.value);
    if (initialized || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    initialized = true;

    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaListener = (event: MediaQueryListEvent) => {
      if (!followSystem.value) return;
      setTheme(event.matches ? 'dark' : 'light', { persist: false });
    };
    mediaQuery.addEventListener('change', mediaListener);
  };

  const reset = () => {
    followSystem.value = true;
    try {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // 忽略存储异常
    }
    setTheme(getSystemTheme(), { persist: false });
  };

  return {
    theme,
    isDark,
    followSystem,
    setTheme,
    initTheme,
    reset
  };
});
