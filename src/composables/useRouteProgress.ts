/**
 * @module composables/useRouteProgress
 * @description 全局轻量路由导航进度状态管理（用于异步路由 chunk 加载时即时反馈，消除点击无反应体感）。
 * 正确处理被新导航打断的 `NavigationFailureType.cancelled`，防止旧导航取消误关新导航的进度条。
 */

import { isNavigationFailure, NavigationFailureType } from 'vue-router';

const isNavigating = ref(false);
const pendingPath = ref<string | null>(null);

let routerHooked = false;
let finishTimerId: number | null = null;
let navSeq = 0;

export function useRouteProgress() {
  const router = useRouter();

  if (!routerHooked) {
    routerHooked = true;

    router.beforeEach((to, from) => {
      if (to.fullPath !== from.fullPath) {
        navSeq += 1;
        if (finishTimerId !== null) {
          window.clearTimeout(finishTimerId);
          finishTimerId = null;
        }
        isNavigating.value = true;
        pendingPath.value = to.path;
      }
      return true;
    });

    const stopNavigation = (expectedSeq: number) => {
      if (expectedSeq !== navSeq) return;
      pendingPath.value = null;
      if (finishTimerId !== null) {
        window.clearTimeout(finishTimerId);
      }
      finishTimerId = window.setTimeout(() => {
        finishTimerId = null;
        if (expectedSeq === navSeq) {
          isNavigating.value = false;
        }
      }, 160);
    };

    router.afterEach((_to, _from, failure) => {
      // 被后续更新的导航取代而触发的 cancelled 不应提前关闭新导航的加载反馈
      if (isNavigationFailure(failure, NavigationFailureType.cancelled)) {
        return;
      }
      stopNavigation(navSeq);
    });

    router.onError(() => {
      stopNavigation(navSeq);
    });
  }

  return {
    isNavigating: readonly(isNavigating),
    pendingPath: readonly(pendingPath)
  };
}
