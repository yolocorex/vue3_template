/**
 * @module api/http/setup
 * @description 应用层 HTTP 适配器装配入口：将 Pinia（用户态、Loading、WebSocket）、
 * Vue Router 与 Element Plus 消息组件注入底层 HTTP 封装，实现单向低耦合绑定。
 */

import pinia from '@/store';
import { useLoadingStore } from '@/store/loading';
import { useUserStore } from '@/store/user';
import { useWebSocketStore } from '@/store/websocket';
import router from '@/router';
import { configureHttp } from './client';

let initialized = false;

/**
 * 初始化 HTTP 外部适配器（幂等，应在 `src/main.ts` 完成 `app.use(pinia)` 与 `app.use(router)` 后调用）。
 */
export function setupHttpClient(): void {
  if (initialized) return;
  initialized = true;

  configureHttp({
    getAccessToken: () => useUserStore(pinia).accessToken,

    onTokenRefreshed: (payload) => {
      const userStore = useUserStore(pinia);
      userStore.setAccessToken(payload.accessToken);
      if (payload.user) {
        userStore.setUserInfo(payload.user);
      }
      // 若当前存在活跃 WebSocket 连接，平滑同步新令牌而不中断 TCP 长连接
      useWebSocketStore(pinia).syncToken(payload.accessToken);
    },

    onAuthExpired: (message, silent) => {
      useUserStore(pinia).clearAuth({ broadcast: true });
      if (!silent) {
        ElMessage.error(message);
      }

      const currentRoute = router.currentRoute.value;
      if (currentRoute.path !== '/login') {
        void router.replace({
          path: '/login',
          query: { redirect: currentRoute.fullPath }
        });
      }
    },

    onLoadingStart: () => useLoadingStore(pinia).startLoading(),
    onLoadingEnd: () => useLoadingStore(pinia).stopLoading(),
    onErrorMessage: (message) => ElMessage.error(message)
  });
}
