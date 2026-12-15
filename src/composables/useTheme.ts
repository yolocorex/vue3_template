/**
 * @module composables/useTheme
 * @description 高性能明暗主题切换与 View Transitions API 圆形扩散动画组合式函数。
 *
 * 性能优化与容错要点：
 * - 视觉效果与参照项目一致：以点击/控件中心为圆心，1000ms 圆形 `clip-path` 全屏扩散（`::view-transition-new(root)`）；
 * - 切换瞬间临时挂载 `html.theme-transitioning` 冻结局部 CSS transition，保证快照清晰且扩散期主线程零多余 Repaint；
 * - 对 `startViewTransition` 同步异常与快速连点提供完整兜底，确保 `.theme-transitioning` 永不滞留锁死全局过渡。
 */

import { useThemeStore } from '@/store/theme';
import type { ThemeMode } from '@/store/theme';

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
}

type StartViewTransitionFn = (updateCallback: () => void | Promise<void>) => ViewTransitionLike;

const TRANSITION_DURATION_MS = 1000;
const TRANSITION_CLASS = 'theme-transitioning';

let activeTransition: ViewTransitionLike | null = null;
let activeAnimation: Animation | null = null;

const resolveOriginPoint = (origin?: MouseEvent | HTMLElement | null): { x: number; y: number } => {
  if (typeof window === 'undefined') {
    return { x: 0, y: 0 };
  }

  if (origin && 'clientX' in origin) {
    // 键盘回车/空格触发 click 时 clientX/clientY 均为 0，回退至按钮几何中心
    if (origin.clientX !== 0 || origin.clientY !== 0) {
      return { x: origin.clientX, y: origin.clientY };
    }
    const targetEl = origin.currentTarget instanceof HTMLElement ? origin.currentTarget : null;
    if (targetEl) {
      const rect = targetEl.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }

  if (origin && origin instanceof HTMLElement) {
    const rect = origin.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
};

const canUseViewTransition = (): boolean => {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const doc = document as Document & { startViewTransition?: StartViewTransitionFn };
  if (typeof doc.startViewTransition !== 'function') return false;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return false;
  }
  return true;
};

export function useTheme() {
  const themeStore = useThemeStore();

  const setThemeWithTransition = (
    target: ThemeMode,
    origin?: MouseEvent | HTMLElement | null
  ): void => {
    if (themeStore.theme === target) return;

    if (!canUseViewTransition()) {
      themeStore.setTheme(target, { persist: true });
      return;
    }

    // 快速连续点击时优雅中止上一次过渡，并无条件清理旧引用
    if (activeAnimation) {
      activeAnimation.cancel();
      activeAnimation = null;
    }
    if (activeTransition) {
      try {
        activeTransition.skipTransition?.();
      } catch {
        // 忽略已完成的过渡
      }
      activeTransition = null;
    }

    const { x, y } = resolveOriginPoint(origin);
    const targetRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const root = document.documentElement;
    root.classList.add(TRANSITION_CLASS);

    const doc = document as Document & { startViewTransition: StartViewTransitionFn };
    let transition: ViewTransitionLike;
    try {
      transition = doc.startViewTransition(async () => {
        themeStore.setTheme(target, { persist: true });
        await nextTick();
      });
    } catch {
      // 同步抛错时立即清除冻结类并降级直切，杜绝永久禁用全站 CSS transition
      root.classList.remove(TRANSITION_CLASS);
      themeStore.setTheme(target, { persist: true });
      return;
    }

    activeTransition = transition;

    transition.ready
      .then(() => {
        if (activeTransition !== transition) return;
        activeAnimation = root.animate(
          {
            clipPath: [`circle(0% at ${x}px ${y}px)`, `circle(${targetRadius}px at ${x}px ${y}px)`]
          },
          {
            duration: TRANSITION_DURATION_MS,
            easing: 'ease-in-out',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      })
      .catch(() => {
        // 忽略被后续点击跳过或浏览器中止的过渡
      });

    transition.finished
      .catch(() => {
        // 忽略中止异常
      })
      .finally(() => {
        if (activeTransition === transition) {
          activeTransition = null;
          activeAnimation = null;
          root.classList.remove(TRANSITION_CLASS);
        }
      });
  };

  const toggleTheme = (origin?: MouseEvent | HTMLElement | null): void => {
    const next: ThemeMode = themeStore.isDark ? 'light' : 'dark';
    setThemeWithTransition(next, origin);
  };

  return {
    theme: computed(() => themeStore.theme),
    isDark: computed(() => themeStore.isDark),
    setThemeWithTransition,
    toggleTheme
  };
}
