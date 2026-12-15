/**
 * @module api/http/refresh
 * @description 独立的令牌刷新客户端与单飞（Single-Flight）并发锁。
 *
 * 设计动机：
 * 1. 使用独立于业务 `httpInstance` 的 Axios 实例，避免刷新接口返回 401 时再次进入业务 401 拦截器造成死循环；
 * 2. 维护单调递增 `authEpoch` 与 `AbortController`，当用户主动登出、收到跨标签登出广播或切换账号登录时，
 *    立即中止并作废在途刷新请求，彻底杜绝“已登出状态复活”或“跨账号凭据污染”；
 * 3. 仅通过回调钩子通知外部更新内存态，不反向依赖 Pinia 或具体 Store。
 */

import axios from 'axios';
import type { CommonResponse, RefreshTokenPayload } from './types';
import { HttpError } from './error';
import { config } from '@/config';

/** 独立刷新客户端：强制 withCredentials: true，确保浏览器自动携带 HttpOnly Refresh Cookie */
const refreshClient = axios.create({
  baseURL: config.AXIOS_BASE_URL,
  timeout: config.AXIOS_TIMEOUT,
  withCredentials: true
});

/** 当前进行中的刷新 Promise（单飞锁，并发 401 共享同一次网络请求） */
let inflightRefresh: Promise<string> | null = null;

/** 当前在途刷新请求的 AbortController */
let inflightController: AbortController | null = null;

/** 单调递增认证代际版本号：每次登出或新登录递增，使旧代际在途刷新自动失效 */
let authEpoch = 0;

/** 令牌刷新成功后的外部同步钩子，由 client/setup 阶段注入 */
let onTokenRefreshedHook: ((payload: RefreshTokenPayload) => void) | null = null;

/**
 * 注册令牌刷新成功回调（用于同步内存 Store 与活跃 WebSocket 凭据）。
 */
export function setTokenRefreshedHandler(handler: (payload: RefreshTokenPayload) => void): void {
  onTokenRefreshedHook = handler;
}

/**
 * 查询当前认证代际版本号（用于保护并发 restoreSession / login 竞态）。
 */
export function getAuthEpoch(): number {
  return authEpoch;
}

/**
 * 递增认证代际并立即中止在途刷新请求（登出、跨标签登出或新账号登录时必须调用）。
 */
export function invalidateRefreshSession(): number {
  authEpoch += 1;
  if (inflightController) {
    inflightController.abort();
    inflightController = null;
  }
  inflightRefresh = null;
  return authEpoch;
}

/**
 * 查询当前是否正处于令牌刷新中。
 */
export function isTokenRefreshing(): boolean {
  return inflightRefresh !== null;
}

/**
 * 通过 HttpOnly Refresh Cookie 静默换取新的短效内存 Access Token。
 */
export function refreshAccessToken(): Promise<string> {
  if (inflightRefresh) {
    return inflightRefresh;
  }

  const requestEpoch = authEpoch;
  const controller = new AbortController();
  inflightController = controller;

  const task = refreshClient
    .post<CommonResponse<RefreshTokenPayload>>(config.AUTH_REFRESH_URL, undefined, {
      signal: controller.signal
    })
    .then((res) => {
      // 飞行期间若已发生登出或切号登录，立即丢弃过期刷新结果，防止会话复活/跨号串号
      if (requestEpoch !== authEpoch || controller.signal.aborted) {
        throw new HttpError('会话已变更，刷新结果已作废', { kind: 'canceled' });
      }

      const body = res.data;
      if (body.code !== '200' || !body.data?.accessToken) {
        throw new HttpError(body.message || '刷新令牌失败', {
          kind: 'auth',
          status: res.status,
          code: body.code,
          raw: res
        });
      }

      onTokenRefreshedHook?.(body.data);
      return body.data.accessToken;
    })
    .catch((err: unknown) => {
      if (err instanceof HttpError) {
        throw err;
      }
      if (axios.isCancel(err) || requestEpoch !== authEpoch) {
        throw new HttpError('会话已变更，刷新已取消', { kind: 'canceled', raw: err });
      }
      throw new HttpError('登录状态已失效，请重新登录', {
        kind: 'auth',
        status: axios.isAxiosError(err) ? err.response?.status : undefined,
        raw: err
      });
    })
    .finally(() => {
      if (inflightRefresh === task) {
        inflightRefresh = null;
      }
      if (inflightController === controller) {
        inflightController = null;
      }
    });

  inflightRefresh = task;
  return task;
}
