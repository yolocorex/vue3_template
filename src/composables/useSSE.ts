/**
 * @module composables/useSSE
 * @description Vue 3 SSE 流式通信组合式函数：提供响应式连接态管理，并在组件/作用域销毁时自动关闭流连接，
 * 彻底避免页面卸载后后台流持续消费或触发已销毁组件的状态更新。
 */

import type { SSEConnection, SSEConnectionState, SSEEvent, SSERequestOptions } from '@/api/sse';
import { sse } from '@/api/sse';

/**
 * 在 Vue 组件中以响应式方式消费 Fetch SSE 流。
 *
 * @template T - 单条 SSE 事件 `data` 类型（配合 `parseJson: true` 可获得强类型推导）
 * @template R - 请求体（`body`）类型
 * @returns 响应式连接状态及 `start` / `stop` 控制方法
 */
export function useSSE<T = string, R = unknown>() {
  /** 当前底层连接句柄（非深度响应，避免 Proxy 包装 AbortController 与 Promise） */
  const connection = shallowRef<SSEConnection | null>(null);

  /** 当前有限状态机状态 */
  const state = ref<SSEConnectionState>('idle');

  /** 最近一次收到的非中止错误 */
  const error = shallowRef<unknown>(null);

  /** 最近一次收到的服务端事件 ID */
  const lastEventId = ref<string | undefined>(undefined);

  /** 是否正处于连接中、推流中或重连中 */
  const isStreaming = computed(
    () => state.value === 'connecting' || state.value === 'open' || state.value === 'reconnecting'
  );

  /**
   * 主动停止当前活跃 SSE 流连接。
   */
  const stop = () => {
    if (connection.value) {
      connection.value.close();
      connection.value = null;
    }
  };

  /**
   * 启动新的 SSE 流连接（若当前已有活跃流，会先自动安全关闭旧流防并发串流）。
   *
   * @param options - SSE 请求选项与事件回调
   * @returns 新建的 SSEConnection 句柄
   */
  const start = (options: SSERequestOptions<T, R>): SSEConnection => {
    stop();
    error.value = null;

    const conn = sse.connect<T, R>({
      ...options,
      onStateChange: (nextState) => {
        state.value = nextState;
        options.onStateChange?.(nextState);
      },
      onMessage: (event: SSEEvent<T>) => {
        if (event.id !== undefined) {
          lastEventId.value = event.id;
        }
        options.onMessage?.(event);
      },
      onError: (err) => {
        error.value = err;
        options.onError?.(err);
      },
      onClose: () => {
        if (connection.value === conn) {
          connection.value = null;
        }
        options.onClose?.();
      }
    });

    connection.value = conn;
    return conn;
  };

  // 组件或 EffectScope 销毁时自动释放底层流与定时器，防止内存与网络泄漏
  onScopeDispose(() => {
    stop();
  });

  return {
    state,
    error,
    lastEventId,
    isStreaming,
    start,
    stop
  };
}
