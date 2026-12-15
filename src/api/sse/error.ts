/**
 * @module api/sse/error
 * @description 结构化 SSE 异常类与类型守卫，统一区分主动中止、鉴权失效、HTTP 异常、空闲超时与解析失败。
 */

/** SSE 异常分类枚举 */
export type SSEErrorKind =
  | 'aborted'
  | 'network'
  | 'http'
  | 'auth'
  | 'timeout'
  | 'parse'
  | 'protocol';

/** 构造 SSEError 的元信息选项 */
export interface SSEErrorOptions {
  /** 错误分类 */
  kind: SSEErrorKind;
  /** HTTP 状态码（网络中断/超时/解析错误时为空） */
  status?: number;
  /** 该错误是否允许进入指数退避重连流程 */
  retryable?: boolean;
  /** 底层原始异常对象 */
  raw?: unknown;
}

/**
 * 统一 SSE 异常类。
 */
export class SSEError extends Error {
  /** 错误分类 */
  readonly kind: SSEErrorKind;
  /** HTTP 状态码 */
  readonly status?: number;
  /** 是否属于主动中止（用户调用 `close()` 或外部 `AbortSignal` 触发） */
  readonly isAborted: boolean;
  /** 是否可自动重连恢复 */
  readonly retryable: boolean;
  /** 底层原始异常 */
  readonly raw?: unknown;

  constructor(message: string, options: SSEErrorOptions) {
    super(message);
    this.name = 'SSEError';
    this.kind = options.kind;
    this.status = options.status;
    this.isAborted = options.kind === 'aborted';
    this.retryable = options.retryable ?? false;
    this.raw = options.raw;
  }
}

/**
 * 判断未知异常是否为 SSEError 实例。
 *
 * @param error - 待判定的异常
 * @returns 是否为 SSEError
 */
export function isSSEError(error: unknown): error is SSEError {
  return error instanceof SSEError;
}

/**
 * 判断未知异常是否属于主动取消/中止场景（业务层可静默跳过错误提示）。
 *
 * @param error - 待判定的异常
 * @returns 若为中止异常返回 true
 */
export function isSSEAbortedError(error: unknown): boolean {
  if (error instanceof SSEError) {
    return error.isAborted;
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  return false;
}
