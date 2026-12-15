/**
 * @module api/http/client
 * @description Axios 核心实例与请求/响应拦截器实现。
 *
 * 安全与低耦合约束：
 * - 不直接导入 Pinia、Vue Router 或 Element Plus，统一通过 `configureHttp(adapters)` 注入；
 * - 仅向同源或配置的 `AXIOS_BASE_URL` 源自动附加 `Authorization: Bearer`，杜绝向第三方跨域绝对 URL 泄露凭据；
 * - `accessToken` 为空时主动移除旧 `Authorization` 头，防止重试携带登出前凭据。
 */

import axios, { AxiosHeaders } from 'axios';
import type { AxiosError, AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import type { HttpAdapters, MyAxiosRequestConfig } from './types';
import { HttpError } from './error';
import { refreshAccessToken, setTokenRefreshedHandler } from './refresh';
import { config } from '@/config';

/** HTTP 状态码对应的用户友好提示映射 */
const HTTP_STATUS_MESSAGES: Record<number, string> = {
  400: '请求参数错误，请检查输入(400)',
  401: '用户未登录或登录状态失效，请重新登录(401)',
  403: '您没有权限访问该功能(403)',
  404: '请求的资源不存在(404)',
  405: '请求方法不被允许，请联系管理员(405)',
  408: '请求超时，请重试(408)',
  413: '上传内容过大，请检查文件大小或参数(413)',
  429: '操作过于频繁，请稍后再试(429)',
  500: '服务器开小差了，请稍后再试(500)',
  502: '网关异常，请稍后重试(502)',
  503: '服务暂时不可用，请稍后再试(503)',
  504: '请求超时，请稍后再试(504)',
  505: '请求协议不被支持，请联系管理员(505)'
};

/** 401 失效防抖窗口（毫秒），防止并发请求刷新失败时重复弹窗与跳转 */
const AUTH_EXPIRED_DEBOUNCE_MS = 3000;

/** 默认空实现适配器，确保单测或未装配阶段调用不崩溃 */
const noopAdapters: HttpAdapters = {
  getAccessToken: () => '',
  onTokenRefreshed: () => {},
  onAuthExpired: () => {},
  onLoadingStart: () => {},
  onLoadingEnd: () => {},
  onErrorMessage: () => {}
};

let adapters: HttpAdapters = { ...noopAdapters };
let isHandlingAuthExpired = false;

/**
 * 校验目标请求 URL 是否属于可信认证源（当前页面同源或配置的 `AXIOS_BASE_URL` 源），
 * 防止向第三方跨域绝对 URL 自动泄露 `Authorization: Bearer`。
 */
export function isTrustedAuthUrl(url?: string, baseURL?: string): boolean {
  if (!url) return true;
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(url) && !url.startsWith('//')) {
    return true;
  }

  try {
    const pageOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost';
    const targetOrigin = new URL(url, pageOrigin).origin;
    if (targetOrigin === pageOrigin) return true;

    const effectiveBase = baseURL ?? config.AXIOS_BASE_URL;
    if (effectiveBase && /^https?:\/\//i.test(effectiveBase)) {
      return targetOrigin === new URL(effectiveBase).origin;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * 注入或覆盖 HTTP 外部依赖适配器（通常在应用入口 `setupHttpClient()` 调用一次）。
 */
export function configureHttp(customAdapters: Partial<HttpAdapters>): void {
  adapters = {
    ...adapters,
    ...customAdapters
  };
  setTokenRefreshedHandler((payload) => adapters.onTokenRefreshed(payload));
}

/**
 * 获取当前生效的 HTTP 适配器（供内部管道调用统一错误提示等能力）。
 */
export function getHttpAdapters(): Readonly<HttpAdapters> {
  return adapters;
}

/** 防抖触发认证彻底失效回调（同时供 HTTP 与 SSE 复用，防止并发 401 重复弹窗与跳转） */
export const notifyAuthExpired = (message: string, silent = false): void => {
  if (isHandlingAuthExpired) return;
  isHandlingAuthExpired = true;
  adapters.onAuthExpired(message, silent);
  setTimeout(() => {
    isHandlingAuthExpired = false;
  }, AUTH_EXPIRED_DEBOUNCE_MS);
};

/** 安全更新或移除请求配置中的 Authorization 头（兼容 AxiosHeaders 实例与普通对象） */
const applyAuthorizationHeader = (
  requestConfig: MyAxiosRequestConfig,
  accessToken: string
): void => {
  if (requestConfig.headers instanceof AxiosHeaders) {
    if (accessToken) {
      requestConfig.headers.set('Authorization', `Bearer ${accessToken}`);
    } else {
      requestConfig.headers.delete('Authorization');
    }
    return;
  }

  const nextHeaders: Record<string, unknown> = {
    ...(requestConfig.headers as Record<string, unknown>)
  };
  if (accessToken) {
    nextHeaders['Authorization'] = `Bearer ${accessToken}`;
  } else {
    delete nextHeaders['Authorization'];
    delete nextHeaders['authorization'];
  }
  requestConfig.headers = nextHeaders as MyAxiosRequestConfig['headers'];
};

/** 主业务 Axios 实例 */
export const httpInstance: AxiosInstance = axios.create({
  baseURL: config.AXIOS_BASE_URL,
  timeout: config.AXIOS_TIMEOUT
});

// 请求拦截器：控制全局 Loading 计数并按同源安全基线注入短效 Access Token
httpInstance.interceptors.request.use(
  (
    reqConfig: InternalAxiosRequestConfig & MyAxiosRequestConfig
  ): InternalAxiosRequestConfig & MyAxiosRequestConfig => {
    if (!reqConfig.ignoreLoading) {
      reqConfig._loadingStarted = true;
      adapters.onLoadingStart();
    }

    const shouldAttachAuth =
      reqConfig.attachAuthToExternal || isTrustedAuthUrl(reqConfig.url, reqConfig.baseURL);

    if (shouldAttachAuth) {
      const accessToken = adapters.getAccessToken();
      if (accessToken) {
        reqConfig.headers.set('Authorization', `Bearer ${accessToken}`);
      } else {
        reqConfig.headers.delete('Authorization');
      }
    }

    return reqConfig;
  },
  (error: AxiosError): Promise<never> => {
    const reqConfig = error.config as MyAxiosRequestConfig | undefined;
    if (reqConfig?._loadingStarted) {
      reqConfig._loadingStarted = false;
      adapters.onLoadingEnd();
    }
    return Promise.reject(
      new HttpError(error.message || '请求初始化失败', {
        kind: 'network',
        raw: error
      })
    );
  }
);

// 响应拦截器：回收 Loading、静默透传取消异常、处理 401 单飞刷新重放与统一 HTTP 异常映射
httpInstance.interceptors.response.use(
  (
    response: AxiosResponse & { config: MyAxiosRequestConfig }
  ): AxiosResponse & { config: MyAxiosRequestConfig } => {
    if (response.config._loadingStarted) {
      response.config._loadingStarted = false;
      adapters.onLoadingEnd();
    }
    return response;
  },
  async (error: AxiosError): Promise<AxiosResponse | never> => {
    const originalConfig = error.config as MyAxiosRequestConfig | undefined;

    if (originalConfig?._loadingStarted) {
      originalConfig._loadingStarted = false;
      adapters.onLoadingEnd();
    }

    // 主动取消请求：返回结构化 canceled 错误，不弹全局提示
    if (axios.isCancel(error)) {
      return Promise.reject(
        new HttpError('请求已取消', {
          kind: 'canceled',
          raw: error
        })
      );
    }

    const suppressToast = Boolean(
      originalConfig?.silentError || originalConfig?._suppressErrorToast
    );

    if (error.response) {
      const status = error.response.status;

      // 401 鉴权失效：先尝试单飞静默刷新并重放原请求（仅限未重试且未显式跳过的请求）
      if (status === 401) {
        if (originalConfig && !originalConfig._retry && !originalConfig.skipAuthRefresh) {
          originalConfig._retry = true;
          try {
            const newAccessToken = await refreshAccessToken();
            applyAuthorizationHeader(originalConfig, newAccessToken);
            return httpInstance.request(originalConfig);
          } catch (refreshError) {
            // 若刷新因登出/切号被作废取消，不再触发多余失效弹窗
            if (refreshError instanceof HttpError && refreshError.isCanceled) {
              return Promise.reject(refreshError);
            }
            const expiredMsg = HTTP_STATUS_MESSAGES[401] || '登录状态失效，请重新登录';
            // 即使 silentError 为 true 也必须触发状态清理，仅静默错误提示弹窗
            notifyAuthExpired(expiredMsg, Boolean(originalConfig.silentError));
            return Promise.reject(
              refreshError instanceof HttpError
                ? refreshError
                : new HttpError(expiredMsg, { kind: 'auth', status: 401, raw: refreshError })
            );
          }
        }

        // 登录/登出等跳过自动刷新的接口：仅提示服务端文案，避免触发强制登出死循环
        const serverMsg = (error.response.data as { message?: string } | undefined)?.message;
        const authMessage = serverMsg || HTTP_STATUS_MESSAGES[401] || '认证失败';

        if (originalConfig?.skipAuthRefresh) {
          if (!suppressToast) {
            adapters.onErrorMessage(authMessage);
          }
        } else {
          // 已重放仍返回 401：彻底判定登录态失效（silentError 仅静默 Toast，不跳过清理）
          notifyAuthExpired(authMessage, Boolean(originalConfig?.silentError));
        }

        return Promise.reject(
          new HttpError(authMessage, {
            kind: 'auth',
            status: 401,
            raw: error
          })
        );
      }

      const httpMessage = HTTP_STATUS_MESSAGES[status] || `请求错误(${status})`;
      if (!suppressToast) {
        adapters.onErrorMessage(httpMessage);
      }
      return Promise.reject(
        new HttpError(httpMessage, {
          kind: 'http',
          status,
          raw: error
        })
      );
    }

    const networkMessage = error.message || '网络连接异常，请稍后重试';
    if (!suppressToast) {
      adapters.onErrorMessage(networkMessage);
    }
    return Promise.reject(
      new HttpError(networkMessage, {
        kind: 'network',
        raw: error
      })
    );
  }
);
