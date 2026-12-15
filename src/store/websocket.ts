/**
 * @module store/websocket
 * @description WebSocket 业务连接态管理 Store（Pinia Setup Store）。
 *
 * 关键设计：
 * 1. 使用 `shallowRef` 保存 `WebSocketManager` 类实例，避免 Vue 深层 Proxy 代理原生 Socket；
 * 2. 连接状态由底层状态机 `onStateChange` 真实驱动，`connected` 作为派生只读计算属性保持兼容；
 * 3. 提供 `syncToken()` 供 HTTP 刷新适配器在令牌轮换后平滑续期。
 */

import type { WSConnectionState, WebSocketManager } from '@/api/websocket';
import { WebSocketSingleton } from '@/api/websocket';

export const useWebSocketStore = defineStore('websocket', () => {
  /** 底层 WebSocketManager 实例（浅响应，严禁改用深度 ref） */
  const socket = shallowRef<WebSocketManager | null>(null);

  /** 真实连接有限状态机状态 */
  const connectionState = ref<WSConnectionState>('idle');

  /** 当前连接绑定的用户 ID */
  const userId = ref<string | null>(null);

  /** 当前连接使用的短效访问令牌（仅存内存） */
  const token = ref<string | null>(null);

  /** 派生状态：当前是否已处于可用连接态 */
  const connected = computed(() => connectionState.value === 'open');

  /** 派生状态：是否具备建立连接的前置凭据 */
  const isReady = computed(() => Boolean(userId.value && token.value));

  const handleStateChange = (nextState: WSConnectionState) => {
    connectionState.value = nextState;
  };

  /**
   * 按用户凭据建立或复用全局 WebSocket 连接。
   *
   * @param uid - 用户 ID
   * @param tk - 短效 Access Token
   */
  const connect = (uid?: string, tk?: string) => {
    if (!uid || !tk) return;

    if (
      socket.value &&
      userId.value === uid &&
      token.value === tk &&
      socket.value.connectionState !== 'closed'
    ) {
      return;
    }

    userId.value = uid;
    token.value = tk;

    socket.value = WebSocketSingleton.getInstance(uid, tk, {
      onStateChange: handleStateChange
    });
    connectionState.value = socket.value?.connectionState ?? 'idle';
  };

  /**
   * 配合 HTTP 401 静默刷新平滑同步新 Access Token（不中断已有 TCP 长连接）。
   *
   * @param newToken - 刷新后的新 Access Token
   */
  const syncToken = (newToken: string) => {
    if (!socket.value || !newToken) return;
    token.value = newToken;
    WebSocketSingleton.updateToken(newToken);
  };

  /**
   * 主动断开并销毁连接（登出或登录态失效时调用）。
   */
  const disconnect = () => {
    WebSocketSingleton.destroy();
    socket.value = null;
    connectionState.value = 'closed';
    userId.value = null;
    token.value = null;
  };

  /**
   * 强制重建底层连接（用于异常恢复场景）。
   */
  const reconnect = () => {
    if (!userId.value || !token.value) return;

    WebSocketSingleton.destroy();
    connectionState.value = 'reconnecting';
    socket.value = WebSocketSingleton.getInstance(userId.value, token.value, {
      onStateChange: handleStateChange
    });
  };

  return {
    // state
    socket,
    connectionState,
    userId,
    token,

    // getters
    connected,
    isReady,

    // actions
    connect,
    syncToken,
    disconnect,
    reconnect
  };
});
