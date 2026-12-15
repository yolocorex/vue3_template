/**
 * @module api/http/request
 * @description 统一请求编排管道：串联参数归一化、多级缓存解析、内外 AbortSignal 合并、
 * 同页防重与切页取消、可选瞬时故障退避重试、304 降级回退、Blob 错误体解包及业务码校验。
 */

import { AxiosHeaders } from 'axios';
import type { AxiosResponse } from 'axios';
import type {
  CacheOptions,
  CommonResponse,
  CustomizeOpt,
  HttpMethod,
  MyAxiosRequestConfig,
  Service
} from './types';
import { getHttpAdapters, httpInstance } from './client';
import { cacheRequest, isHttpCacheStrategy } from './cache';
import { bindExternalAbortSignal, cancelRequest } from './cancel';
import { HttpError, isCanceledError } from './error';

/** 允许进行瞬时故障自动重试的网关/服务端临时状态码 */
const RETRYABLE_HTTP_STATUS = new Set([408, 502, 503, 504]);

/** 默认重试基准延迟与最大退避上限（毫秒） */
const DEFAULT_RETRY_DELAY_MS = 500;
const MAX_RETRY_DELAY_MS = 30000;

/** 浅克隆请求头，避免拦截器或缓存层原地修改调用方传入的 headers 对象 */
const cloneHeaders = (
  headers?: MyAxiosRequestConfig['headers']
): MyAxiosRequestConfig['headers'] => {
  if (!headers) return {};
  if (headers instanceof AxiosHeaders) {
    return AxiosHeaders.from(headers);
  }
  return { ...(headers as Record<string, unknown>) } as MyAxiosRequestConfig['headers'];
};

/**
 * 归一化生成实际提交给 Axios 的请求配置（克隆 headers，统一处理 params/data 归属与默认 ignoreLoading）。
 */
const buildAxiosConfig = <R>(
  method: HttpMethod,
  url: string,
  params: R | undefined,
  config: MyAxiosRequestConfig | undefined,
  useBodyForDelete: boolean,
  signal: AbortSignal
): MyAxiosRequestConfig => {
  const {
    ignoreLoading = true,
    signal: _ignoredExternalSignal,
    headers,
    ...restConfig
  } = config || {};
  const axiosConfig: MyAxiosRequestConfig = {
    url,
    method,
    ...restConfig,
    headers: cloneHeaders(headers),
    ignoreLoading,
    signal
  };

  if (method === 'get' || (method === 'delete' && !useBodyForDelete)) {
    axiosConfig.params = params;
  } else {
    axiosConfig.data = params;
  }

  return axiosConfig;
};

/** 规范化非负整数重试次数（拦截 NaN / Infinity / 负数，防无限重试风暴） */
const normalizeRetryCount = (raw: number): number =>
  Number.isFinite(raw) ? Math.min(10, Math.max(0, Math.floor(raw))) : 0;

/** 规范化重试延迟基准值 */
const normalizeRetryDelay = (raw: number): number =>
  Number.isFinite(raw) ? Math.min(MAX_RETRY_DELAY_MS, Math.max(50, raw)) : DEFAULT_RETRY_DELAY_MS;

/**
 * 判定异常是否属于可安全重试的瞬时故障（排除取消、4xx 业务/鉴权错误）。
 */
const isRetryableError = (error: unknown): boolean => {
  if (isCanceledError(error)) return false;
  if (error instanceof HttpError) {
    if (error.kind === 'network') return true;
    if (error.kind === 'http' && error.status !== undefined) {
      return RETRYABLE_HTTP_STATUS.has(error.status);
    }
  }
  return false;
};

/** 响应可取消信号的异步休眠，避免重试等待期间路由已切换仍继续发起请求 */
const sleepWithSignal = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new HttpError('请求已取消', { kind: 'canceled' }));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new HttpError('请求已取消', { kind: 'canceled' }));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });

/**
 * 执行底层请求并在显式开启 `retry > 0` 时对瞬时网络/网关故障进行指数退避重试。
 * 中间失败轮次临时抑制错误弹窗，仅当重试全部耗尽或遇到不可重试错误时由最终失败触发一次提示。
 */
async function executeWithRetry<P>(
  axiosConfig: MyAxiosRequestConfig,
  maxRetries: number,
  baseDelayMs: number,
  signal: AbortSignal
): Promise<AxiosResponse<P>> {
  let attempt = 0;

  while (true) {
    const hasMoreAttempts = attempt < maxRetries;
    const attemptConfig: MyAxiosRequestConfig = {
      ...axiosConfig,
      headers: cloneHeaders(axiosConfig.headers),
      _retry: false,
      _loadingStarted: false,
      _suppressErrorToast: hasMoreAttempts
    };

    try {
      return await httpInstance.request<P>(attemptConfig);
    } catch (error) {
      if (!hasMoreAttempts || !isRetryableError(error) || signal.aborted) {
        // 若中间轮次已抑制弹窗但遇到不可重试的错误（如 403/404），此处补弹一次
        if (
          hasMoreAttempts &&
          !axiosConfig.silentError &&
          !isCanceledError(error) &&
          error instanceof HttpError &&
          error.kind !== 'auth'
        ) {
          getHttpAdapters().onErrorMessage(error.message);
        }
        throw error;
      }
      attempt += 1;
      const delay = Math.min(MAX_RETRY_DELAY_MS, baseDelayMs * Math.pow(2, attempt - 1));
      await sleepWithSignal(delay, signal);
    }
  }
}

/**
 * 当 `responseType === 'blob'` 且服务端实际返回 `application/json` 错误体时，
 * 自动将 Blob 解码为 JSON，避免业务层将报错报文当作正常文件下载。
 */
async function unwrapBlobPayload<P>(
  res: AxiosResponse<P>,
  responseType?: MyAxiosRequestConfig['responseType']
): Promise<{ isBinary: boolean; payload: P }> {
  if (responseType !== 'blob') {
    return { isBinary: false, payload: res.data };
  }

  const contentType = res.headers['content-type'];
  if (typeof contentType === 'string' && contentType.includes('application/json')) {
    const text = await (res.data as unknown as Blob).text();
    try {
      return { isBinary: false, payload: JSON.parse(text) as P };
    } catch (parseErr) {
      throw new HttpError('服务端 JSON 响应解析失败', {
        kind: 'http',
        status: res.status,
        raw: parseErr
      });
    }
  }

  return { isBinary: true, payload: res.data };
}

/** 移除条件验证头以在 304 本地缓存恰被淘汰时发起一次无条件回源 */
const stripConditionalHeaders = (
  headers?: MyAxiosRequestConfig['headers']
): MyAxiosRequestConfig['headers'] => {
  const cloned = cloneHeaders(headers);
  if (cloned instanceof AxiosHeaders) {
    cloned.delete('If-None-Match');
    cloned.delete('If-Modified-Since');
    return cloned;
  }
  const record = cloned as Record<string, unknown>;
  delete record['If-None-Match'];
  delete record['If-Modified-Since'];
  delete record['if-none-match'];
  delete record['if-modified-since'];
  return record as MyAxiosRequestConfig['headers'];
};

/**
 * 统一 HTTP 请求编排函数。
 */
function request<T, P = CommonResponse<T>, R = unknown, Full extends boolean = false>(
  method: HttpMethod,
  url: string,
  params?: R,
  config?: MyAxiosRequestConfig,
  customizeOpt?: CustomizeOpt & { fullResponseData?: Full }
): Promise<Full extends true ? AxiosResponse : P> {
  const {
    fullResponseData = false,
    handleBusinessCode = true,
    useBodyForDelete = false,
    autoCancelRequests = true,
    dedupe = true,
    httpConditionalCache = 'none',
    strategy = 'none',
    ttl = 0,
    retry = 0,
    retryDelay = DEFAULT_RETRY_DELAY_MS
  } = customizeOpt || {};

  const safeRetries = normalizeRetryCount(retry);
  const safeRetryDelay = normalizeRetryDelay(retryDelay);

  const controller = new AbortController();
  const unbindExternalSignal = bindExternalAbortSignal(controller, config?.signal);
  const axiosConfig = buildAxiosConfig(
    method,
    url,
    params,
    config,
    useBodyForDelete,
    controller.signal
  );

  // 1. 生成稳定请求指纹并尝试命中本地缓存（防御异常抛出导致外部信号监听器泄漏）
  let requestKey: string;
  let newRule: CacheOptions | null;
  let cacheData: (Full extends true ? AxiosResponse : P) | null;

  try {
    requestKey = cancelRequest.getRequestKey(axiosConfig);
    const resolved = cacheRequest.resolveCache<Full extends true ? AxiosResponse : P>(
      axiosConfig,
      strategy,
      ttl,
      requestKey,
      httpConditionalCache
    );
    newRule = resolved.newRule;
    cacheData = resolved.cacheData;
  } catch (err) {
    unbindExternalSignal();
    return Promise.reject(
      err instanceof HttpError
        ? err
        : new HttpError('请求参数初始化异常', { kind: 'network', raw: err })
    );
  }

  if (cacheData !== null) {
    unbindExternalSignal();
    return Promise.resolve(cacheData);
  }

  const activeRule: CacheOptions | null = newRule;

  // 启用 HTTP 协商缓存时放行 304 状态码进入成功分支
  if (isHttpCacheStrategy(activeRule?.strategy) && !axiosConfig.validateStatus) {
    axiosConfig.validateStatus = (status) => (status >= 200 && status < 300) || status === 304;
  }

  // 2. 注册同页防重取消与全量/切页自动取消
  if (dedupe) {
    cancelRequest.cancelPreviousRequest(requestKey, controller);
  }
  const routeRequestId = cancelRequest.generateRequestId(url);
  cancelRequest.addCurrentRequest(autoCancelRequests, routeRequestId, controller);

  // 3. 发起请求并执行统一后置解析
  return executeWithRetry<P>(axiosConfig, safeRetries, safeRetryDelay, controller.signal)
    .then(async (initialRes) => {
      let res = initialRes;

      // 304 协商缓存命中：复用本地缓存数据并续期；若极端情况下本地已被 LRU 淘汰，去掉条件头回源一次
      if (res.status === 304 && isHttpCacheStrategy(activeRule?.strategy)) {
        const remoteCache = cacheRequest.applyRemoteCache<Full extends true ? AxiosResponse : P>(
          requestKey,
          activeRule.strategy,
          activeRule,
          res.headers as AxiosHeaders
        );
        if (remoteCache !== null) {
          return remoteCache;
        }
        const fallbackConfig: MyAxiosRequestConfig = {
          ...axiosConfig,
          headers: stripConditionalHeaders(axiosConfig.headers),
          validateStatus: undefined
        };
        res = await httpInstance.request<P>(fallbackConfig);
      }

      if (fullResponseData) {
        return res as Full extends true ? AxiosResponse : never;
      }

      if (!handleBusinessCode) {
        cacheRequest.applyLocalCache<P>(
          requestKey,
          activeRule,
          res.headers as AxiosHeaders,
          res.data
        );
        return res.data as Full extends true ? never : P;
      }

      const { isBinary, payload } = await unwrapBlobPayload(res, config?.responseType);
      if (isBinary) {
        return payload as Full extends true ? never : P;
      }

      const bizBody = payload as P & { code?: string; message?: string };
      if (bizBody.code === '200') {
        cacheRequest.applyLocalCache<P>(
          requestKey,
          activeRule,
          res.headers as AxiosHeaders,
          payload
        );
        return payload as Full extends true ? never : P;
      }

      const errorMessage = bizBody.message || '请求异常';
      if (!config?.silentError) {
        getHttpAdapters().onErrorMessage(errorMessage);
      }
      throw new HttpError(errorMessage, {
        kind: 'business',
        status: res.status,
        code: bizBody.code,
        raw: payload
      });
    })
    .finally(() => {
      unbindExternalSignal();
      cancelRequest.removeCurrentRequest(routeRequestId);
      if (dedupe) {
        cancelRequest.removePreviousRequest(requestKey, controller);
      }
    });
}

/**
 * 创建指定 HTTP 方法的强类型请求函数。
 */
export const createService = (method: HttpMethod): Service => {
  return (options) => {
    const { url, params, config, customizeOpt } = options;
    return request(method, url, params, config, customizeOpt);
  };
};

export default createService;
