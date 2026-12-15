/**
 * @module api/sse/setup
 * @description 应用层 SSE 适配器装配入口：将 Pinia（内存 Access Token）、HTTP 单飞刷新锁、
 * 与全局防抖 401 失效回调注入底层 SSE 客户端，实现单向低耦合绑定。
 */

import pinia from '@/store';
import { useUserStore } from '@/store/user';
import { notifyAuthExpired } from '@/api/http/client';
import { refreshAccessToken } from '@/api/http/refresh';
import { configureSSE } from './client';

let initialized = false;

/**
 * 初始化 SSE 外部适配器（幂等，应在 `src/main.ts` 完成 `app.use(pinia)` 与 `app.use(router)` 后调用）。
 */
export function setupSSEClient(): void {
  if (initialized) return;
  initialized = true;

  configureSSE({
    getAccessToken: () => useUserStore(pinia).accessToken,

    // 复用 HTTP 模块的单飞刷新锁，确保 HTTP 与 SSE 同时 401 时也仅向后端发一次 /auth/refresh
    refreshAccessToken: () => refreshAccessToken(),

    // 与 HTTP 共享统一防抖的 401 失效处理，防止并发 SSE/HTTP 同时 401 触发多次登出与弹窗
    onAuthExpired: (message) => {
      notifyAuthExpired(message);
    },

    onErrorMessage: (message) => ElMessage.error(message)
  });
}
