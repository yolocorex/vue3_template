/**
 * @module api/sse/client
 * @description 基于原生 Fetch ReadableStream 的企业级 SSE 客户端。
 *
 * 核心特性：
 * 1. 低耦合依赖注入与同源安全基线：仅向同源或配置 API 源自动附带 Bearer Token，防第三方 URL 泄露凭据；
 * 2. 401 透明续期：首包握手遇到 401 时复用全局单飞刷新锁换取新内存 Access Token 后原地重连；
 * 3. 断点续传：自动记录服务端下发的 `id` 并在重连时附带 `Last-Event-ID` 请求头；
 * 4. 健壮生命周期：建连成功清零重连计数、`retry:` 最小下限防 0ms 风暴、隔离用户回调异常并及时释放未消费响应流。
 */

import type {
  SSEAdapters,
  SSEConnection,
  SSEConnectionState,
  SSEEvent,
  SSERequestOptions
} from './types';
import { SSEError, isSSEAbortedError } from './error';
import { SSEParser } from './parser';
import { isTrustedAuthUrl } from '@/api/http/client';
import { config } from '@/config';

/** 可安全进入自动重连的临时 HTTP 状态码 */
const RETRYABLE_HTTP_STATUS = new Set([408, 429, 500, 502, 503, 504]);

/** 默认配置常量 */
const DEFAULT_MAX_RETRIES = 5;
const DEFAULT_RETRY_BASE_MS = 1000;
const MIN_RETRY_DELAY_MS = 200;
const DEFAULT_RETRY_MAX_MS = 30000;
const DEFAULT_IDLE_TIMEOUT_MS = 60000;
const JITTER_RATIO = 0.2;

/** 默认无副作用适配器，保障单元测试与未装配环境安全运行 */
const noopAdapters: SSEAdapters = {
  getAccessToken: () => '',
  refreshAccessToken: () =>
    Promise.reject(new SSEError('未配置刷新令牌适配器', { kind: 'auth', status: 401 })),
  onAuthExpired: () => {},
  onErrorMessage: () => {}
};

let adapters: SSEAdapters = { ...noopAdapters };

/** 全局活跃 SSE 连接集合（用于登出或 401 彻底失效时原子中止全部流） */
const activeConnections = new Set<SSEConnection>();

/**
 * 注入或覆盖 SSE 外部依赖适配器（通常由 `setupSSEClient()` 在应用入口调用一次）。
 */
export function configureSSE(customAdapters: Partial<SSEAdapters>): void {
  adapters = {
    ...adapters,
    ...customAdapters
  };
}

/**
 * 主动关闭当前全部活跃的 SSE 流连接（登出 / 切换账号 / 401 彻底失效时调用）。
 */
export function closeAllSSEConnections(): void {
  const snapshot = Array.from(activeConnections);
  snapshot.forEach((conn) => conn.close());
  activeConnections.clear();
}

/** 获取当前活跃 SSE 连接数量（便于监控与单元测试） */
export function getActiveSSECount(): number {
  return activeConnections.size;
}

/** 判断请求体是否为原生 Fetch BodyInit（无需 JSON 序列化） */
const isNativeBodyInit = (body: unknown): body is BodyInit => {
  if (typeof body === 'string') return true;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return true;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return true;
  if (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) return true;
  if (ArrayBuffer.isView(body)) return true;
  if (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream) return true;
  return false;
};

/**
 * 拼接完整请求 URL（兼容绝对路径、相对路径及额外查询参数）。
 */
export function buildSSEUrl(
  rawUrl: string,
  params?: SSERequestOptions['params'],
  baseUrl = config.AXIOS_BASE_URL
): string {
  const isAbsolute = /^https?:\/\//i.test(rawUrl);
  let fullUrl: string;

  if (isAbsolute) {
    fullUrl = rawUrl;
  } else {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const cleanPath = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
    fullUrl = `${cleanBase}${cleanPath}`;
  }

  if (!params) return fullUrl;

  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null) {
      search.append(key, String(val));
    }
  }

  const queryString = search.toString();
  if (!queryString) return fullUrl;
  return fullUrl.includes('?') ? `${fullUrl}&${queryString}` : `${fullUrl}?${queryString}`;
}

/**
 * 计算带 ±20% 随机抖动（Jitter）的指数退避延迟，并设最小下限防 `retry: 0` 重连风暴。
 */
const computeBackoffDelay = (attempt: number, baseDelay: number, maxDelay: number): number => {
  const safeBase = Math.max(
    MIN_RETRY_DELAY_MS,
    Number.isFinite(baseDelay) ? baseDelay : DEFAULT_RETRY_BASE_MS
  );
  const safeMax = Math.max(safeBase, Number.isFinite(maxDelay) ? maxDelay : DEFAULT_RETRY_MAX_MS);
  const exponential = Math.min(safeBase * Math.pow(2, attempt), safeMax);
  const jitter = 1 + (Math.random() * 2 - 1) * JITTER_RATIO;
  return Math.max(MIN_RETRY_DELAY_MS, Math.round(exponential * jitter));
};

/** 可响应 AbortSignal 的异步等待（确保调用 `close()` 时立刻结束重连等待） */
const waitWithAbort = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new SSEError('SSE 连接已中止', { kind: 'aborted' }));
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      reject(new SSEError('SSE 连接已中止', { kind: 'aborted' }));
    };

    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal.addEventListener('abort', onAbort, { once: true });
  });

/** 当浏览器处于离线状态时挂起等待 `online` 事件（或外部中止信号） */
const waitUntilOnline = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new SSEError('SSE 连接已中止', { kind: 'aborted' }));
      return;
    }
    if (typeof window === 'undefined' || typeof navigator === 'undefined' || navigator.onLine) {
      resolve();
      return;
    }

    const cleanup = () => {
      window.removeEventListener('online', onOnline);
      signal.removeEventListener('abort', onAbort);
    };
    const onOnline = () => {
      cleanup();
      resolve();
    };
    const onAbort = () => {
      cleanup();
      reject(new SSEError('SSE 连接已中止', { kind: 'aborted' }));
    };

    window.addEventListener('online', onOnline, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
  });

/** 尝试从非 2xx 响应体提取可读错误消息（兼容 JSON 业务信封与纯文本） */
const extractResponseErrorMessage = async (response: Response): Promise<string> => {
  try {
    const contentType = response.headers.get('content-type') || '';
    const text = await response.text();
    if (!text) return `SSE 请求失败(${response.status})`;
    if (contentType.includes('application/json')) {
      const parsed = JSON.parse(text) as { message?: string };
      return parsed.message || `SSE 请求失败(${response.status})`;
    }
    return text.slice(0, 200);
  } catch {
    return `SSE 请求失败(${response.status})`;
  }
};

/** 静默取消未消费的 Response Body 流以释放底层连接 */
const cancelResponseBody = (response: Response): void => {
  if (response.body && !response.bodyUsed) {
    void response.body.cancel().catch(() => {});
  }
};

/**
 * 发起并托管一条基于 Fetch 的 SSE 流式连接。
 */
export function createSSEConnection<T = string, R = unknown>(
  options: SSERequestOptions<T, R>
): SSEConnection {
  const {
    url,
    method = 'GET',
    params,
    body,
    headers: customHeaders,
    withCredentials = false,
    skipAuthRefresh = false,
    silentError = false,
    signal: externalSignal,
    autoReconnect = true,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryBaseDelay = DEFAULT_RETRY_BASE_MS,
    retryMaxDelay = DEFAULT_RETRY_MAX_MS,
    idleTimeout = DEFAULT_IDLE_TIMEOUT_MS,
    lastEventId: initialLastEventId,
    parseJson = false,
    onOpen,
    onMessage,
    onError,
    onClose,
    onStateChange
  } = options;

  const safeMaxRetries = Number.isFinite(maxRetries)
    ? Math.max(0, Math.floor(maxRetries))
    : DEFAULT_MAX_RETRIES;
  const masterController = new AbortController();
  let currentState: SSEConnectionState = 'idle';
  let serverRetryOverride: number | undefined;
  let closed = false;

  const setState = (next: SSEConnectionState) => {
    if (currentState === next) return;
    currentState = next;
    onStateChange?.(next);
  };

  // 将调用方传入的外部 AbortSignal 桥接到主控制器，避免泄露监听
  const onExternalAbort = () => {
    closed = true;
    masterController.abort();
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      closed = true;
      masterController.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const parser = new SSEParser(
    (rawEvent) => {
      if (rawEvent.retry !== undefined) {
        serverRetryOverride = Math.max(MIN_RETRY_DELAY_MS, rawEvent.retry);
      }

      if (!onMessage) return;

      if (!parseJson) {
        try {
          onMessage(rawEvent as unknown as SSEEvent<T>);
        } catch (callbackErr) {
          onError?.(callbackErr);
        }
        return;
      }

      let parsedData: T;
      try {
        parsedData = JSON.parse(rawEvent.rawData) as T;
      } catch (parseErr) {
        // 单条事件 JSON 解析失败时向上报错但不强行中断后续流消费
        onError?.(
          new SSEError('SSE 事件数据 JSON 解析失败', {
            kind: 'parse',
            retryable: false,
            raw: { error: parseErr, rawData: rawEvent.rawData }
          })
        );
        return;
      }

      // 将业务回调执行移出 JSON.parse 的 try/catch，避免业务异常被误判为 JSON 解析错误
      try {
        onMessage({
          ...rawEvent,
          data: parsedData
        });
      } catch (callbackErr) {
        onError?.(callbackErr);
      }
    },
    initialLastEventId,
    (retryMs) => {
      serverRetryOverride = Math.max(MIN_RETRY_DELAY_MS, retryMs);
    }
  );

  /** 构造单次 fetch 请求头与请求体（仅向可信同源目标自动附带 Authorization） */
  const buildRequestInit = (targetUrl: string, attemptSignal: AbortSignal): RequestInit => {
    const reqHeaders = new Headers({
      Accept: 'text/event-stream',
      'Cache-Control': 'no-cache'
    });

    if (customHeaders) {
      for (const [k, v] of Object.entries(customHeaders)) {
        reqHeaders.set(k, v);
      }
    }

    if (isTrustedAuthUrl(targetUrl)) {
      const token = adapters.getAccessToken();
      if (token && !reqHeaders.has('Authorization')) {
        reqHeaders.set('Authorization', `Bearer ${token}`);
      }
    }

    if (parser.lastEventId) {
      reqHeaders.set('Last-Event-ID', parser.lastEventId);
    }

    const init: RequestInit = {
      method,
      headers: reqHeaders,
      credentials: withCredentials ? 'include' : 'same-origin',
      signal: attemptSignal
    };

    if (body !== undefined && method !== 'GET') {
      if (isNativeBodyInit(body)) {
        init.body = body;
      } else {
        if (!reqHeaders.has('Content-Type')) {
          reqHeaders.set('Content-Type', 'application/json');
        }
        init.body = JSON.stringify(body);
      }
    }

    return init;
  };

  /**
   * 执行单次流式连接尝试（包含 401 单飞刷新原地重发、响应校验与带空闲超时的分片读取循环）。
   */
  const runSingleAttempt = async (onOpened: () => void): Promise<boolean> => {
    const targetUrl = buildSSEUrl(url, params);
    let hasRefreshed401 = false;

    while (true) {
      if (masterController.signal.aborted) {
        throw new SSEError('SSE 连接已中止', { kind: 'aborted' });
      }

      const attemptController = new AbortController();
      let idleTimedOut = false;
      let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;

      const cancelActiveReader = () => {
        if (activeReader) {
          const readerToCancel = activeReader;
          activeReader = null;
          void readerToCancel.cancel().catch(() => {});
        }
      };

      const onMasterAbort = () => {
        attemptController.abort();
        cancelActiveReader();
      };
      masterController.signal.addEventListener('abort', onMasterAbort, { once: true });

      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      const clearIdleTimer = () => {
        if (idleTimer !== undefined) {
          clearTimeout(idleTimer);
          idleTimer = undefined;
        }
      };
      const resetIdleTimer = () => {
        if (idleTimeout <= 0) return;
        clearIdleTimer();
        idleTimer = setTimeout(() => {
          idleTimedOut = true;
          attemptController.abort();
          cancelActiveReader();
        }, idleTimeout);
      };

      try {
        resetIdleTimer();
        const response = await fetch(
          targetUrl,
          buildRequestInit(targetUrl, attemptController.signal)
        );

        // 401 透明续期：复用单飞锁刷新短效内存 Access Token，并在当前尝试内立刻重试一次
        if (response.status === 401) {
          clearIdleTimer();
          if (!skipAuthRefresh && !hasRefreshed401) {
            cancelResponseBody(response);
            hasRefreshed401 = true;
            try {
              await adapters.refreshAccessToken();
              continue;
            } catch (refreshErr) {
              if (closed || masterController.signal.aborted || isSSEAbortedError(refreshErr)) {
                throw new SSEError('SSE 连接已中止', { kind: 'aborted', raw: refreshErr });
              }
              const msg = '登录状态已失效，请重新登录(401)';
              if (!silentError) {
                adapters.onAuthExpired(msg);
              }
              throw new SSEError(msg, {
                kind: 'auth',
                status: 401,
                retryable: false,
                raw: refreshErr
              });
            }
          }

          const authMsg = await extractResponseErrorMessage(response);
          if (!closed && !masterController.signal.aborted && !silentError) {
            if (skipAuthRefresh) {
              adapters.onErrorMessage(authMsg);
            } else {
              adapters.onAuthExpired(authMsg);
            }
          }
          throw new SSEError(authMsg, { kind: 'auth', status: 401, retryable: false });
        }

        if (!response.ok) {
          clearIdleTimer();
          const httpMsg = await extractResponseErrorMessage(response);
          throw new SSEError(httpMsg, {
            kind: 'http',
            status: response.status,
            retryable: RETRYABLE_HTTP_STATUS.has(response.status)
          });
        }

        // 防御后端在 HTTP 200 下返回业务错误 JSON（而非 text/event-stream）
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          clearIdleTimer();
          const bizMsg = await extractResponseErrorMessage(response);
          throw new SSEError(bizMsg, {
            kind: 'protocol',
            status: response.status,
            retryable: false
          });
        }

        if (!response.body) {
          clearIdleTimer();
          throw new SSEError('响应体不支持 ReadableStream 流式读取', {
            kind: 'protocol',
            status: response.status,
            retryable: false
          });
        }

        setState('open');
        onOpened();

        // 隔离 onOpen 用户回调异常，并检查回调内是否已主动调用 connection.close()
        try {
          onOpen?.(response);
        } catch (openErr) {
          onError?.(openErr);
        }
        if (closed || masterController.signal.aborted) {
          cancelResponseBody(response);
          throw new SSEError('SSE 连接已中止', { kind: 'aborted' });
        }

        const reader = response.body.getReader();
        activeReader = reader;
        try {
          while (true) {
            resetIdleTimer();
            const { done, value } = await reader.read();
            if (idleTimedOut && !masterController.signal.aborted) {
              throw new SSEError(`SSE 流空闲超时（超过 ${idleTimeout}ms 未收到数据）`, {
                kind: 'timeout',
                retryable: true
              });
            }
            if (masterController.signal.aborted) {
              throw new SSEError('SSE 连接已中止', { kind: 'aborted' });
            }
            if (done) {
              clearIdleTimer();
              parser.flush();
              return true;
            }
            if (value) {
              parser.feed(value);
            }
          }
        } finally {
          clearIdleTimer();
          activeReader = null;
          reader.releaseLock();
        }
      } catch (err) {
        clearIdleTimer();
        if (idleTimedOut && !masterController.signal.aborted) {
          throw new SSEError(`SSE 流空闲超时（超过 ${idleTimeout}ms 未收到数据）`, {
            kind: 'timeout',
            retryable: true,
            raw: err
          });
        }
        if (masterController.signal.aborted || isSSEAbortedError(err)) {
          throw new SSEError('SSE 连接已中止', { kind: 'aborted', raw: err });
        }
        if (err instanceof SSEError) {
          throw err;
        }
        throw new SSEError(err instanceof Error ? err.message : 'SSE 网络连接中断', {
          kind: 'network',
          retryable: true,
          raw: err
        });
      } finally {
        clearIdleTimer();
        masterController.signal.removeEventListener('abort', onMasterAbort);
      }
    }
  };

  /** 主生命周期调度协程：负责重连退避、网络恢复等待与最终清理 */
  const runLifecycle = async (): Promise<void> => {
    let retryAttempt = 0;

    try {
      while (!closed && !masterController.signal.aborted) {
        setState(retryAttempt === 0 ? 'connecting' : 'reconnecting');

        try {
          const completedNormally = await runSingleAttempt(() => {
            // 连接成功建立后重置连续失败计数，确保长连接在长期运行中能持续容错恢复
            retryAttempt = 0;
          });
          if (completedNormally) {
            return;
          }
        } catch (err) {
          if (closed || isSSEAbortedError(err)) {
            return;
          }

          const sseError =
            err instanceof SSEError
              ? err
              : new SSEError('SSE 连接异常', { kind: 'network', retryable: true, raw: err });

          onError?.(sseError);

          const canRetry = autoReconnect && sseError.retryable && retryAttempt < safeMaxRetries;
          if (!canRetry) {
            if (!silentError && sseError.kind !== 'auth') {
              adapters.onErrorMessage(sseError.message);
            }
            return;
          }

          // 若当前浏览器明确处于离线状态，先等待恢复联网再进行退避重连
          setState('reconnecting');
          await waitUntilOnline(masterController.signal);

          const baseDelay = serverRetryOverride ?? retryBaseDelay;
          const delay = computeBackoffDelay(retryAttempt, baseDelay, retryMaxDelay);
          retryAttempt += 1;
          parser.resetForReconnect();

          await waitWithAbort(delay, masterController.signal);
        }
      }
    } catch (waitErr) {
      if (!isSSEAbortedError(waitErr)) {
        onError?.(waitErr);
      }
    } finally {
      closed = true;
      externalSignal?.removeEventListener('abort', onExternalAbort);
      activeConnections.delete(connection);
      setState('closed');
      onClose?.();
    }
  };

  const connection: SSEConnection = {
    close: () => {
      if (closed) return;
      closed = true;
      masterController.abort();
    },
    get state() {
      return currentState;
    },
    get lastEventId() {
      return parser.lastEventId;
    },
    done: Promise.resolve()
  };

  activeConnections.add(connection);
  const donePromise = runLifecycle();
  Object.defineProperty(connection, 'done', {
    value: donePromise,
    enumerable: true
  });

  return connection;
}

/**
 * 业务层便捷 SSE 客户端门面对象。
 */
export const sse = {
  /** 发起通用 Fetch SSE 连接 */
  connect: createSSEConnection,

  /** 发起 GET 方式 SSE 连接 */
  get<T = string>(
    url: string,
    options: Omit<SSERequestOptions<T, never>, 'url' | 'method' | 'body'> = {}
  ): SSEConnection {
    return createSSEConnection<T, never>({ ...options, url, method: 'GET' });
  },

  /** 发起 POST 方式 SSE 连接 */
  post<T = string, R = unknown>(
    url: string,
    body?: R,
    options: Omit<SSERequestOptions<T, R>, 'url' | 'method' | 'body'> = {}
  ): SSEConnection {
    return createSSEConnection<T, R>({ ...options, url, method: 'POST', body });
  },

  /** 主动关闭全局所有活跃 SSE 连接 */
  closeAll: closeAllSSEConnections
};
