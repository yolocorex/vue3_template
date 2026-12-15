/**
 * @module api/http/error
 * @description 统一的结构化 HTTP 错误模型与类型守卫，屏蔽底层 Axios/业务/取消错误形态差异。
 */

/** HTTP 错误分类枚举 */
export type HttpErrorKind = 'canceled' | 'network' | 'http' | 'business' | 'auth';

/** 构造 HttpError 时的可选元信息 */
export interface HttpErrorOptions {
  /** 错误分类 */
  kind: HttpErrorKind;
  /** HTTP 状态码（网络中断或纯业务错误时可能为空） */
  status?: number;
  /** 服务端业务状态码（如 CommonResponse.code） */
  code?: string;
  /** 底层原始异常对象，便于日志上报或调试排查 */
  raw?: unknown;
}

/**
 * 统一 HTTP 异常类。
 *
 * 业务层在 `catch` 块中可通过 `isHttpError(err)` / `isCanceledError(err)` 稳定区分
 * 请求取消、认证失效、HTTP 状态异常、业务错误与网络中断，避免散落的类型猜测。
 */
export class HttpError extends Error {
  /** 错误分类 */
  readonly kind: HttpErrorKind;
  /** HTTP 状态码 */
  readonly status?: number;
  /** 业务错误码 */
  readonly code?: string;
  /** 底层原始异常 */
  readonly raw?: unknown;
  /** 是否属于主动取消（同页防重或路由切换触发） */
  readonly isCanceled: boolean;

  constructor(message: string, options: HttpErrorOptions) {
    super(message);
    this.name = 'HttpError';
    this.kind = options.kind;
    this.status = options.status;
    this.code = options.code;
    this.raw = options.raw;
    this.isCanceled = options.kind === 'canceled';
  }
}

/**
 * 判断未知异常是否为结构化 HttpError 实例。
 *
 * @param error - 待判定的异常对象
 * @returns 是否为 HttpError 实例
 */
export function isHttpError(error: unknown): error is HttpError {
  return error instanceof HttpError;
}

/**
 * 判断未知异常是否属于“请求被主动取消”场景（用于业务层静默跳过错误处理）。
 *
 * @param error - 待判定的异常对象
 * @returns 若为取消错误返回 true，否则返回 false
 */
export function isCanceledError(error: unknown): boolean {
  if (error instanceof HttpError) {
    return error.isCanceled;
  }
  if (typeof error === 'object' && error !== null && 'canceled' in error) {
    return Boolean((error as { canceled?: unknown }).canceled);
  }
  return false;
}
