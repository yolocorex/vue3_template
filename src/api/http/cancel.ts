/**
 * @module api/http/cancel
 * @description 请求取消控制器：提供稳定且对二进制/集合/异常日期安全的请求指纹计算、
 * 同页重复请求防重取消、路由切换批量取消、登出全量取消以及内外 AbortSignal 合并能力。
 */

import type { AxiosRequestConfig, GenericAbortSignal } from 'axios';

/** 用于识别不可安全序列化为同值字符串的二进制/流式载荷 */
const isBinaryOrFormPayload = (value: unknown): boolean => {
  if (typeof FormData !== 'undefined' && value instanceof FormData) return true;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
  if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) return true;
  if (ArrayBuffer.isView(value)) return true;
  return false;
};

const binaryTokenMap = new WeakMap<object, number>();
let binaryTokenSeq = 0;

const getBinaryObjectToken = (value: object): string => {
  let token = binaryTokenMap.get(value);
  if (token === undefined) {
    binaryTokenSeq += 1;
    token = binaryTokenSeq;
    binaryTokenMap.set(value, token);
  }
  return `"[Binary#${token}]"`;
};

/**
 * 确定性对象序列化函数：
 * 1. 普通对象按键名排序后序列化，保证 `{ a: 1, b: 2 }` 与 `{ b: 2, a: 1 }` 生成一致指纹；
 * 2. 安全处理嵌套 `FormData`/`Blob`/`ArrayBuffer`/`Map`/`Set`/`RegExp`/`URLSearchParams` 与 `Date(NaN)`；
 * 3. 遇到循环引用时安全降级为占位标记，杜绝 `JSON.stringify` 或 `toISOString` 抛出异常。
 */
export function stableSerialize(value: unknown, seen = new WeakSet<object>()): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';

  const type = typeof value;
  if (type === 'string' || type === 'number' || type === 'boolean') {
    return JSON.stringify(value);
  }
  if (type === 'bigint') {
    return `"${value.toString()}n"`;
  }
  if (type !== 'object') {
    return String(value);
  }

  const obj = value as object;
  if (isBinaryOrFormPayload(obj)) {
    return getBinaryObjectToken(obj);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '"[InvalidDate]"' : JSON.stringify(value.toISOString());
  }
  if (value instanceof RegExp) {
    return JSON.stringify(value.toString());
  }
  if (typeof URLSearchParams !== 'undefined' && value instanceof URLSearchParams) {
    const entries = Array.from(value.entries()).sort(([a], [b]) => a.localeCompare(b));
    return `URLSearchParams(${JSON.stringify(entries)})`;
  }

  if (seen.has(obj)) {
    return '"[Circular]"';
  }
  seen.add(obj);

  try {
    if (Array.isArray(value)) {
      return `[${value.map((item) => stableSerialize(item, seen)).join(',')}]`;
    }
    if (value instanceof Map) {
      const entries = Array.from(value.entries())
        .map(([k, v]) => `${stableSerialize(k, seen)}=>${stableSerialize(v, seen)}`)
        .sort();
      return `Map{${entries.join(',')}}`;
    }
    if (value instanceof Set) {
      const items = Array.from(value.values())
        .map((item) => stableSerialize(item, seen))
        .sort();
      return `Set[${items.join(',')}]`;
    }

    const record = value as Record<string, unknown>;
    const sortedKeys = Object.keys(record).sort();
    const pairs = sortedKeys
      .filter((key) => record[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${stableSerialize(record[key], seen)}`);
    return `{${pairs.join(',')}}`;
  } finally {
    seen.delete(obj);
  }
}

/**
 * 将调用方传入的外部 `AbortSignal` 桥接到内部 `AbortController`，避免覆盖用户自带的取消逻辑。
 */
export function bindExternalAbortSignal(
  internalController: AbortController,
  externalSignal?: GenericAbortSignal
): () => void {
  if (!externalSignal) return () => {};

  const onExternalAbort = () => {
    internalController.abort();
  };

  if (externalSignal.aborted) {
    internalController.abort();
    return () => {};
  }

  if (typeof externalSignal.addEventListener === 'function') {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    return () => {
      externalSignal.removeEventListener?.('abort', onExternalAbort);
    };
  }

  return () => {};
}

/**
 * 请求取消管理器。
 */
export class CancelRequest {
  /** 同页进行中的请求映射（key -> AbortController），用于重复请求防重取消 */
  private readonly inflightDedupeMap = new Map<string, AbortController>();
  /** 随路由切换自动取消的请求集合（requestId -> AbortController） */
  private readonly routePendingMap = new Map<string, AbortController>();
  /** 全部进行中的请求集合（含 autoCancelRequests: false，供登出时全量清理防跨号缓存投毒） */
  private readonly allInflightMap = new Map<string, AbortController>();
  /** 单调递增请求序号，消除同毫秒内并发同 URL 造成的键碰撞 */
  private requestSeq = 0;

  /**
   * 生成单次请求全局唯一 ID。
   */
  generateRequestId(url: string): string {
    this.requestSeq += 1;
    return `${url}#${this.requestSeq}`;
  }

  /**
   * 计算请求的确定性指纹键（含 baseURL、命名空间前缀 p:/d:，嵌套二进制体自动区分）。
   */
  getRequestKey(config: AxiosRequestConfig): string {
    const method = (config.method || 'get').toLowerCase();
    const baseURL = config.baseURL || '';
    const url = config.url || '';

    const parts: string[] = [method, baseURL, url];
    if (config.params !== undefined) {
      parts.push(
        isBinaryOrFormPayload(config.params)
          ? `p:__bin_${++this.requestSeq}`
          : `p:${stableSerialize(config.params)}`
      );
    }
    if (config.data !== undefined) {
      parts.push(
        isBinaryOrFormPayload(config.data)
          ? `d:__bin_${++this.requestSeq}`
          : `d:${stableSerialize(config.data)}`
      );
    }

    return parts.join('|');
  }

  /**
   * 登记进行中的请求（始终纳入全量集合，按 autoCancelRequests 决定是否纳入路由取消集合）。
   */
  addCurrentRequest(
    autoCancelRequests: boolean,
    requestId: string,
    controller: AbortController
  ): void {
    this.allInflightMap.set(requestId, controller);
    if (autoCancelRequests) {
      this.routePendingMap.set(requestId, controller);
    }
  }

  /**
   * 请求完成后从全量与路由取消集合中移除。
   */
  removeCurrentRequest(requestId: string): void {
    this.allInflightMap.delete(requestId);
    this.routePendingMap.delete(requestId);
  }

  /**
   * 同页防重：若相同指纹的前序请求仍在飞行中，立即中止前序请求并登记本次控制器。
   */
  cancelPreviousRequest(dedupeKey: string, controller: AbortController): void {
    const previous = this.inflightDedupeMap.get(dedupeKey);
    if (previous) {
      previous.abort();
    }
    this.inflightDedupeMap.set(dedupeKey, controller);
  }

  /**
   * 请求结束后安全移除同页防重登记。
   */
  removePreviousRequest(dedupeKey: string, controller: AbortController): void {
    if (this.inflightDedupeMap.get(dedupeKey) === controller) {
      this.inflightDedupeMap.delete(dedupeKey);
    }
  }

  /**
   * 取消全部标记为 `autoCancelRequests: true` 的进行中请求（路由切换时调用）。
   */
  cancelPendingRequests(): void {
    const abortedControllers = new Set(this.routePendingMap.values());
    this.routePendingMap.forEach((controller) => controller.abort());
    this.routePendingMap.clear();

    this.allInflightMap.forEach((controller, id) => {
      if (abortedControllers.has(controller)) {
        this.allInflightMap.delete(id);
      }
    });

    this.inflightDedupeMap.forEach((controller, key) => {
      if (abortedControllers.has(controller)) {
        this.inflightDedupeMap.delete(key);
      }
    });
  }

  /**
   * 取消全部在途 HTTP 请求（包含 `autoCancelRequests: false` 请求，用于登出/切号防缓存投毒与旧凭据残留）。
   */
  cancelAllRequests(): void {
    this.allInflightMap.forEach((controller) => controller.abort());
    this.allInflightMap.clear();
    this.routePendingMap.clear();
    this.inflightDedupeMap.clear();
  }
}

export const cancelRequest = new CancelRequest();
