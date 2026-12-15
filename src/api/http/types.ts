/**
 * @module api/http/types
 * @description HTTP 网络层核心 TypeScript 契约、自定义请求选项与依赖注入适配器接口定义。
 */

import type { AxiosRequestConfig, AxiosResponse } from 'axios';

/**
 * 刷新令牌接口返回的载荷结构。
 */
export interface RefreshTokenPayload {
  /** 新签发的短效内存 Access Token */
  accessToken: string;
  /** 可选过期时长（秒） */
  expiresIn?: number;
  /** 可选一并返回的基础用户信息（便于页面刷新后同步恢复展示） */
  user?: {
    id: number;
    username: string;
  };
}

/**
 * HTTP 层与外部框架/业务层解耦的依赖注入适配器接口。
 *
 * 底层 HTTP 封装严禁直接反向导入 Pinia、Vue Router 或具体 UI 库，
 * 统一在应用启动阶段通过 `configureHttp(adapters)` 注入实现，便于替换 UI 库与单元测试。
 */
export interface HttpAdapters {
  /** 读取当前内存中的短效 Access Token */
  getAccessToken: () => string;
  /** 刷新成功后同步新的 Access Token 及可选用户信息（可同时联动活跃 WS 续期） */
  onTokenRefreshed: (payload: RefreshTokenPayload) => void;
  /** 刷新失败或登录态彻底失效时的统一回调（清理状态、广播登出、跳转登录页；silent 为 true 时静默弹窗） */
  onAuthExpired: (message: string, silent?: boolean) => void;
  /** 开启全局 Loading（由引用计数控制并发） */
  onLoadingStart: () => void;
  /** 结束全局 Loading */
  onLoadingEnd: () => void;
  /** 统一异常消息提示出口（如 Element Plus ElMessage） */
  onErrorMessage: (message: string) => void;
}

/**
 * 扩展后的 Axios 请求配置，挂载全局 Loading、认证刷新控制与重试内部标记。
 */
export interface MyAxiosRequestConfig extends AxiosRequestConfig {
  /** 是否忽略全局全屏 Loading，默认 true（不触发） */
  ignoreLoading?: boolean;
  /** 收到 401 时是否跳过自动刷新（登录/注册/登出/刷新接口必须设为 true） */
  skipAuthRefresh?: boolean;
  /** 是否静默异常，不触发全局错误提示弹窗 */
  silentError?: boolean;
  /** 是否允许向第三方跨域绝对 URL 自动附加 Authorization 头，默认 false（防凭据外泄） */
  attachAuthToExternal?: boolean;
  /** 内部标记：防止同一请求在 401 自动刷新后陷入无限重放循环 */
  _retry?: boolean;
  /** 内部标记：当前请求是否已计入全局 Loading 计数 */
  _loadingStarted?: boolean;
  /** 内部标记：自动重试中间轮次临时静默错误弹窗，仅最终失败时提示 */
  _suppressErrorToast?: boolean;
}

/** 支持的 HTTP 请求方法 */
export type HttpMethod = 'get' | 'post' | 'put' | 'delete' | 'patch';

/** 后端约定的统一业务响应信封结构（以 code === '200' 判定成功） */
export interface CommonResponse<T> {
  /** 业务状态码 */
  code: string;
  /** 业务提示信息 */
  message: string;
  /** 业务数据载荷 */
  data: T;
}

/** HTTP 协商缓存策略类型 */
export type HttpConditionalCache = 'none' | 'etag' | 'lastModified' | 'both';

/** 支持的 7 种请求缓存策略 */
export type Strategy =
  | 'none' // 不缓存
  | 'memory' // 仅进程内存 LRU 缓存（刷新页面清空）
  | 'local' // localStorage 持久化缓存
  | 'session' // sessionStorage 会话级缓存
  | 'localHttpCache' // HTTP 协商缓存（ETag / Last-Modified）+ localStorage
  | 'sessionHttpCache' // HTTP 协商缓存（ETag / Last-Modified）+ sessionStorage
  | 'memoryHttpCache'; // HTTP 协商缓存（ETag / Last-Modified）+ 内存 LRU

/** HTTP 协商缓存子类策略联合类型 */
export type HttpCacheStrategy = 'memoryHttpCache' | 'localHttpCache' | 'sessionHttpCache';

/** 请求缓存规则配置项 */
export interface CacheOptions {
  /** 缓存策略，默认 'none' */
  strategy?: Strategy;
  /** 本地缓存有效期（毫秒），默认 0 */
  ttl?: number;
  /** 规则表动态路径参数匹配类型，默认 'number'（仅在 cacheRules.ts 中生效） */
  paramType?: 'number' | 'string';
}

/** 缓存存储条目数据结构 */
export interface CacheValue<T = unknown> {
  /** 缓存的响应业务数据 */
  data: T;
  /** 过期绝对时间戳（毫秒） */
  expire: number;
  /** HTTP 协商缓存 ETag 响应头 */
  etag?: string;
  /** HTTP 协商缓存 Last-Modified 响应头 */
  lastModified?: string;
}

/** 单次请求的自定义行为控制选项 */
export interface CustomizeOpt extends CacheOptions {
  /** 路由切换时是否自动取消仍在 pending 的请求，默认 true */
  autoCancelRequests?: boolean;
  /** 是否开启同页同指纹重复请求防重取消，默认 true */
  dedupe?: boolean;
  /** 是否将完整 AxiosResponse 原样返回给业务层，默认 false */
  fullResponseData?: boolean;
  /** 是否由统一管道校验业务 code === '200'，默认 true */
  handleBusinessCode?: boolean;
  /** DELETE 请求是否通过 body（data）而非 query（params）传参，默认 false */
  useBodyForDelete?: boolean;
  /** HTTP 协商缓存请求头模式，默认 'none' */
  httpConditionalCache?: HttpConditionalCache;
  /** 瞬时网络/网关故障（超时、502/503/504）自动重试次数，默认 0（不重试） */
  retry?: number;
  /** 首次重试基准退避延迟（毫秒），默认 500 */
  retryDelay?: number;
}

/**
 * 业务层调用 http.get/post/... 时的入参配置。
 *
 * @template R - 请求参数类型（query 或 body），默认 unknown
 * @template Full - 是否返回完整 AxiosResponse，默认 false
 */
export interface ServiceOptions<R = unknown, Full extends boolean = false> {
  /** 相对或完整接口路径 */
  url: string;
  /** 请求参数（GET / 默认 DELETE 作为 query；其余作为 body） */
  params?: R;
  /** 透传 Axios 原生及扩展配置 */
  config?: MyAxiosRequestConfig;
  /** 缓存、取消、重试与响应处理等自定义选项 */
  customizeOpt?: CustomizeOpt & {
    fullResponseData?: Full;
  };
}

/**
 * 通用 HTTP 方法函数签名。
 *
 * @template T - 响应体 data 字段类型
 * @template R - 请求参数类型，默认 unknown
 * @template Full - 是否返回完整 AxiosResponse，默认 false
 */
export type Service = <T, R = unknown, Full extends boolean = false>(
  options: ServiceOptions<R, Full>
) => Promise<Full extends true ? AxiosResponse : CommonResponse<T>>;
