import type { AuthUserSummary, LoginAction } from '@/api/services/user/types';
import { login as loginApi, logout as logoutApi } from '@/api/services/user';
import { cacheRequest } from '@/api/http/cache';
import { cancelRequest } from '@/api/http/cancel';
import { getAuthEpoch, invalidateRefreshSession, refreshAccessToken } from '@/api/http/refresh';
import { closeAllSSEConnections } from '@/api/sse/client';
import { useTabsStore } from '@/store/tabs';
import { useWebSocketStore } from '@/store/websocket';
import router from '@/router';

const AUTH_CHANNEL_NAME = 'vue3-template-auth-sync';

interface AuthSyncMessage {
  type: 'LOGOUT';
}

let authChannel: BroadcastChannel | null = null;
let authChannelBound = false;

const getAuthChannel = (): BroadcastChannel | null => {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!authChannel) {
    authChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
  }
  return authChannel;
};

/**
 * 用户鉴权状态（Web 端双 Token 最佳实践）：
 * - accessToken 仅存内存，绝不写入 localStorage / sessionStorage（防 XSS 窃取长期凭据）
 * - refresh_token 由后端通过 HttpOnly + Secure + SameSite Cookie 管理，JS 零接触
 * - 多标签页登出通过 BroadcastChannel 广播指令同步（不传输任何凭据）
 */
export const useUserStore = defineStore('user', () => {
  const accessToken = ref<string>('');

  const userInfo = ref<AuthUserSummary | null>(null);

  /** 标记本标签页是否已尝试过首屏/刷新静默恢复会话 */
  const sessionChecked = ref<boolean>(false);

  const isAuthenticated = computed(() => Boolean(accessToken.value));

  const setAccessToken = (newAccessToken: string) => {
    accessToken.value = newAccessToken;
  };

  const setUserInfo = (info: AuthUserSummary | null) => {
    userInfo.value = info;
  };

  const clearAuth = (options: { broadcast?: boolean } = {}) => {
    // 1. 立即递增认证代际并中止在途刷新请求，彻底杜绝已登出状态复活或跨账号污染
    invalidateRefreshSession();
    accessToken.value = '';
    userInfo.value = null;
    sessionChecked.value = true;

    // 2. 取消全部在途 HTTP 请求（含 autoCancelRequests: false），清空缓存、SSE、WS 与需鉴权 KeepAlive 页签
    cancelRequest.cancelAllRequests();
    cacheRequest.clearAll();
    closeAllSSEConnections();
    useWebSocketStore().disconnect();
    useTabsStore().closeAuthTabs();

    if (options.broadcast) {
      const channel = getAuthChannel();
      channel?.postMessage({ type: 'LOGOUT' } satisfies AuthSyncMessage);
    }
  };

  /**
   * 页面刷新或新开标签页时，通过 HttpOnly Refresh Cookie 静默恢复内存 accessToken
   */
  const restoreSession = async (): Promise<boolean> => {
    if (isAuthenticated.value) {
      sessionChecked.value = true;
      return true;
    }

    const startEpoch = getAuthEpoch();
    try {
      await refreshAccessToken();
      return Boolean(accessToken.value);
    } catch {
      // 仅当期间未发生新登录/代际变更时清理，防止并发 login() 成功态被旧失败误清
      if (getAuthEpoch() === startEpoch && !isAuthenticated.value) {
        accessToken.value = '';
        userInfo.value = null;
      }
      return false;
    } finally {
      sessionChecked.value = true;
    }
  };

  const login = async (params: LoginAction['Request']) => {
    // 登录前先作废任何残留旧刷新请求，确保新账号不被旧刷新的返回覆盖
    invalidateRefreshSession();
    const res = await loginApi(params);
    invalidateRefreshSession();
    setAccessToken(res.data.accessToken);
    setUserInfo(res.data.user);
    sessionChecked.value = true;
    return res.data;
  };

  const logout = async () => {
    // 先原子切断本地内存凭据、在途请求、SSE/WS 及跨标签会话，再以 HttpOnly Cookie 通知服务端吊销
    clearAuth({ broadcast: true });
    try {
      await logoutApi();
    } catch {
      // 即使网络异常或会话已失效，本地清理已完成
    }
  };

  // 监听同源其他标签页的登出广播，实时清理当前标签页内存态
  if (!authChannelBound) {
    const channel = getAuthChannel();
    if (channel) {
      authChannelBound = true;
      channel.addEventListener('message', (event: MessageEvent<AuthSyncMessage>) => {
        if (event.data?.type === 'LOGOUT') {
          clearAuth({ broadcast: false });
          const currentRoute = router.currentRoute.value;
          if (currentRoute.meta.requiresAuth) {
            void router.replace({
              path: '/login',
              query: { redirect: currentRoute.fullPath }
            });
          }
        }
      });
    }
  }

  return {
    accessToken,
    userInfo,
    sessionChecked,
    isAuthenticated,
    setAccessToken,
    setUserInfo,
    restoreSession,
    clearAuth,
    login,
    logout
  };
});
