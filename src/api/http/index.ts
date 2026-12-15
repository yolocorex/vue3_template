/**
 * @module api/http
 * @description HTTP 网络层对外统一门面（Facade）：汇总导出 `http` 请求方法、适配器装配入口、
 * 缓存与取消控制器、单飞刷新函数及结构化错误工具。
 */

import { createService } from './request';

/** 业务层统一 HTTP 请求方法集合 */
export const http = {
  get: createService('get'),
  post: createService('post'),
  put: createService('put'),
  delete: createService('delete'),
  patch: createService('patch')
};

export { httpInstance, configureHttp } from './client';
export { setupHttpClient } from './setup';
export { cacheRequest, CacheRequest, isHttpCacheStrategy } from './cache';
export { cancelRequest, CancelRequest, stableSerialize, bindExternalAbortSignal } from './cancel';
export { refreshAccessToken, isTokenRefreshing } from './refresh';
export { HttpError, isHttpError, isCanceledError } from './error';
export type {
  CacheOptions,
  CacheValue,
  CommonResponse,
  CustomizeOpt,
  HttpAdapters,
  HttpCacheStrategy,
  HttpConditionalCache,
  HttpMethod,
  MyAxiosRequestConfig,
  RefreshTokenPayload,
  Service,
  ServiceOptions,
  Strategy
} from './types';
export type { HttpErrorKind, HttpErrorOptions } from './error';
