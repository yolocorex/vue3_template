/**
 * @module api/http/cache
 * @description 多级请求缓存引擎：支持规则预编译（O(1) 静态路由 + 预编译动态正则）、
 * LRU 内存容量淘汰、前缀隔离的 Web Storage 清理以及 HTTP 304 协商缓存续期。
 */

import { AxiosHeaders } from 'axios';
import type {
  CacheOptions,
  CacheValue,
  HttpCacheStrategy,
  HttpConditionalCache,
  MyAxiosRequestConfig,
  Strategy
} from './types';
import { cacheRules } from './cacheRules';

/** 校验反序列化后的缓存对象结构，防损坏或篡改的 Storage 条目引发异常 */
const isValidCacheValue = (value: unknown): value is CacheValue =>
  typeof value === 'object' &&
  value !== null &&
  'expire' in value &&
  typeof (value as CacheValue).expire === 'number' &&
  Number.isFinite((value as CacheValue).expire) &&
  'data' in value;

/** 大小写不敏感读取请求头中的指定字段（兼容 AxiosHeaders 与普通对象） */
const readHeaderIgnoreCase = (
  headers: MyAxiosRequestConfig['headers'],
  name: string
): string | undefined => {
  if (!headers) return undefined;
  if (headers instanceof AxiosHeaders) {
    const val = headers.get(name);
    return val != null ? String(val) : undefined;
  }
  const lowerTarget = name.toLowerCase();
  for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
    if (k.toLowerCase() === lowerTarget && v != null) {
      return String(v);
    }
  }
  return undefined;
};

/** 持久化 Storage 缓存键统一命名空间前缀，确保 clearAll() 不会误删业务其他存储项 */
const STORAGE_KEY_PREFIX = 'http_cache:';

/** 进程内存缓存默认最大条目数，防止长生命周期 SPA 无限累积导致内存上涨 */
const DEFAULT_MAX_MEMORY_ENTRIES = 200;

interface CompiledDynamicRule {
  regex: RegExp;
  options: CacheOptions;
}

/**
 * 判断策略是否属于 HTTP 协商缓存模式。
 *
 * @param strategy - 缓存策略名称
 * @returns 是否为 `*HttpCache` 策略
 */
export function isHttpCacheStrategy(strategy?: Strategy): strategy is HttpCacheStrategy {
  return (
    strategy === 'memoryHttpCache' ||
    strategy === 'localHttpCache' ||
    strategy === 'sessionHttpCache'
  );
}

/**
 * 转义正则表达式中的字面特殊字符，防止 URL 中包含 `.`、`?` 等字符破坏动态路由匹配。
 */
const escapeRegexLiteral = (segment: string): string =>
  segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 将缓存规则路径模式编译为精确匹配正则。
 *
 * 例：`'get/article/:id'` -> `/^get\/article\/\d+$/`
 */
const compileDynamicPattern = (pattern: string, paramType?: 'number' | 'string'): RegExp => {
  const paramToken = paramType === 'string' ? '[^/]+' : '\\d+';
  const regexSource = pattern
    .split(/(:[^/]+)/g)
    .map((part) => (part.startsWith(':') ? paramToken : escapeRegexLiteral(part)))
    .join('');
  return new RegExp(`^${regexSource}$`);
};

/**
 * HTTP 多级缓存管理器。
 */
export class CacheRequest {
  /** 内存缓存（利用 Map 插入有序性实现 O(1) LRU 淘汰） */
  private readonly memory = new Map<string, CacheValue>();
  /** 静态路径规则映射表（O(1) 直接查找） */
  private readonly staticRuleMap = new Map<string, CacheOptions>();
  /** 预编译的动态路径规则列表（避免每次请求重复构造 RegExp） */
  private readonly dynamicRules: CompiledDynamicRule[] = [];
  /** 内存缓存最大条目数 */
  private readonly maxMemoryEntries: number;

  /**
   * @param rules - 初始缓存规则表，默认使用 `cacheRules`
   * @param maxMemoryEntries - 内存 LRU 最大条目上限，默认 200
   */
  constructor(
    rules: Record<string, CacheOptions> = cacheRules,
    maxMemoryEntries = DEFAULT_MAX_MEMORY_ENTRIES
  ) {
    this.maxMemoryEntries = Math.max(1, maxMemoryEntries);
    this.compileRules(rules);
  }

  /**
   * 预编译静态与动态路由缓存规则，将匹配开销前移至初始化阶段。
   */
  private compileRules(rules: Record<string, CacheOptions>): void {
    this.staticRuleMap.clear();
    this.dynamicRules.length = 0;

    for (const [pattern, options] of Object.entries(rules)) {
      if (!options || options.strategy === 'none') continue;
      if (pattern.includes(':')) {
        this.dynamicRules.push({
          regex: compileDynamicPattern(pattern, options.paramType),
          options
        });
      } else {
        this.staticRuleMap.set(pattern, options);
      }
    }
  }

  /** 为 Web Storage 键附加命名空间前缀 */
  private toStorageKey(key: string): string {
    return `${STORAGE_KEY_PREFIX}${key}`;
  }

  /**
   * 读取指定策略的缓存条目，并在非协商缓存过期时执行惰性删除。
   *
   * 协商缓存即使本地 TTL 过期仍需保留条目，以便取出历史 `etag`/`lastModified` 发起 304 校验。
   */
  private get(key: string, strategy: Strategy): CacheValue | null {
    const storageKey = this.toStorageKey(key);
    let rawEntry: unknown = null;

    try {
      if (strategy === 'local' || strategy === 'localHttpCache') {
        rawEntry = JSON.parse(localStorage.getItem(storageKey) || 'null') as unknown;
      } else if (strategy === 'session' || strategy === 'sessionHttpCache') {
        rawEntry = JSON.parse(sessionStorage.getItem(storageKey) || 'null') as unknown;
      } else if (strategy === 'memory' || strategy === 'memoryHttpCache') {
        const memEntry = this.memory.get(key) || null;
        // 命中内存缓存时刷新 LRU 位置（移至 Map 末尾）
        if (memEntry) {
          this.memory.delete(key);
          this.memory.set(key, memEntry);
        }
        rawEntry = memEntry;
      }
    } catch {
      // 损坏的 JSON 缓存自动剔除，防止阻断正常网络请求
      this.delete(key, strategy);
      return null;
    }

    if (!rawEntry) return null;
    if (!isValidCacheValue(rawEntry)) {
      this.delete(key, strategy);
      return null;
    }
    const entry = rawEntry;
    if (entry.expire > Date.now() || isHttpCacheStrategy(strategy)) {
      return entry;
    }

    this.delete(key, strategy);
    return null;
  }

  /**
   * 写入指定策略的缓存条目；内存缓存超限时按 LRU 策略淘汰最旧条目。
   */
  private set(key: string, strategy: Strategy, value: CacheValue): void {
    const storageKey = this.toStorageKey(key);

    try {
      if (strategy === 'local' || strategy === 'localHttpCache') {
        localStorage.setItem(storageKey, JSON.stringify(value));
      } else if (strategy === 'session' || strategy === 'sessionHttpCache') {
        sessionStorage.setItem(storageKey, JSON.stringify(value));
      } else if (strategy === 'memory' || strategy === 'memoryHttpCache') {
        if (this.memory.has(key)) {
          this.memory.delete(key);
        } else if (this.memory.size >= this.maxMemoryEntries) {
          // Map 迭代首项即最久未访问条目，O(1) 淘汰
          const oldestKey = this.memory.keys().next().value;
          if (oldestKey !== undefined) {
            this.memory.delete(oldestKey);
          }
        }
        this.memory.set(key, value);
      }
    } catch {
      // 忽略浏览器隐私模式或 Storage 配额溢出异常，保证业务主流程可用
    }
  }

  /**
   * 删除指定键在对应策略下的缓存条目。
   *
   * @param key - 请求指纹键
   * @param strategy - 缓存策略
   */
  delete(key: string, strategy: Strategy): void {
    const storageKey = this.toStorageKey(key);
    try {
      if (strategy === 'local' || strategy === 'localHttpCache') {
        localStorage.removeItem(storageKey);
      } else if (strategy === 'session' || strategy === 'sessionHttpCache') {
        sessionStorage.removeItem(storageKey);
      } else if (strategy === 'memory' || strategy === 'memoryHttpCache') {
        this.memory.delete(key);
      }
    } catch {
      // 忽略受限存储环境异常
    }
  }

  /**
   * 清空全部由本模块托管的 HTTP 缓存（内存 + 带前缀的 localStorage / sessionStorage）。
   *
   * 安全不变量：用户登出或切换账号时必须调用此方法，防止新账号误读上一用户的缓存响应。
   */
  clearAll(): void {
    this.memory.clear();
    this.clearPrefixedStorage(typeof localStorage !== 'undefined' ? localStorage : null);
    this.clearPrefixedStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : null);
  }

  /** 仅删除带 STORAGE_KEY_PREFIX 前缀的存储项，避免影响业务侧其他本地存储 */
  private clearPrefixedStorage(storage: Storage | null): void {
    if (!storage) return;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(STORAGE_KEY_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => storage.removeItem(key));
    } catch {
      // 忽略受限存储环境异常
    }
  }

  /**
   * 按“静态 O(1) 优先、动态预编译正则其次”的顺序匹配预设缓存规则。
   */
  private matchCacheRule(methodAndUrl: string): CacheOptions | null {
    const staticMatch = this.staticRuleMap.get(methodAndUrl);
    if (staticMatch) return staticMatch;

    for (const item of this.dynamicRules) {
      if (item.regex.test(methodAndUrl)) {
        return item.options;
      }
    }
    return null;
  }

  /**
   * 发起请求前解析缓存：命中未过期缓存时直接返回数据；协商缓存过期时自动附加条件请求头。
   *
   * @template T - 期望返回的缓存数据类型
   * @param axiosConfig - 当前请求配置（协商缓存过期时可能原地补充 If-None-Match / If-Modified-Since）
   * @param strategy - 单次请求显式指定的缓存策略
   * @param ttl - 单次请求显式指定的缓存有效期（毫秒）
   * @param key - 请求唯一指纹键
   * @param httpConditionalCache - 协商缓存请求头模式
   * @returns 生效的缓存规则与命中的缓存数据（未命中时为 null）
   */
  resolveCache<T>(
    axiosConfig: MyAxiosRequestConfig,
    strategy: Strategy,
    ttl: number,
    key: string,
    httpConditionalCache: HttpConditionalCache
  ): { newRule: CacheOptions | null; cacheData: T | null } {
    const { url = '', method = 'get', headers } = axiosConfig;
    const cacheControl = readHeaderIgnoreCase(headers, 'Cache-Control');

    // 若调用方显式指定了非 no-cache 的 HTTP 强缓存头，则交由浏览器原生缓存处理
    if (cacheControl && cacheControl.toLowerCase() !== 'no-cache') {
      return { newRule: null, cacheData: null };
    }

    const rule: CacheOptions | null =
      strategy !== 'none' ? { strategy, ttl } : this.matchCacheRule(`${method}${url}`);

    if (!rule || !rule.strategy || rule.strategy === 'none') {
      return { newRule: rule, cacheData: null };
    }

    const entry = this.get(key, rule.strategy);
    if (!entry) {
      return { newRule: rule, cacheData: null };
    }

    if (isHttpCacheStrategy(rule.strategy)) {
      if (Date.now() < entry.expire) {
        return { newRule: rule, cacheData: entry.data as T };
      }

      // 本地 TTL 已过期但仍保留校验头，向服务端发起 304 协商验证
      if (!axiosConfig.headers) {
        axiosConfig.headers = {};
      }
      if ((httpConditionalCache === 'etag' || httpConditionalCache === 'both') && entry.etag) {
        axiosConfig.headers['If-None-Match'] = entry.etag;
      }
      if (
        (httpConditionalCache === 'lastModified' || httpConditionalCache === 'both') &&
        entry.lastModified
      ) {
        axiosConfig.headers['If-Modified-Since'] = entry.lastModified;
      }
      return { newRule: rule, cacheData: null };
    }

    return { newRule: rule, cacheData: entry.data as T };
  }

  /**
   * 服务端返回 HTTP 304 Not Modified 时，复用既有缓存数据并刷新过期时间与校验头。
   *
   * @template T - 缓存数据类型
   * @param key - 请求唯一指纹键
   * @param strategy - 协商缓存策略
   * @param rule - 生效缓存规则
   * @param headers - 304 响应头
   * @returns 复用的缓存数据（若极端情况下本地已被清理则返回 null）
   */
  applyRemoteCache<T>(
    key: string,
    strategy: HttpCacheStrategy,
    rule?: CacheOptions | null,
    headers?: AxiosHeaders
  ): T | null {
    const entry = this.get(key, strategy);
    if (!entry) return null;

    if (rule) {
      const refreshed: CacheValue = {
        ...entry,
        expire: Date.now() + (rule.ttl || 0)
      };
      if (headers?.['etag']) refreshed.etag = String(headers['etag']);
      if (headers?.['last-modified']) refreshed.lastModified = String(headers['last-modified']);
      this.set(key, strategy, refreshed);
    }

    return entry.data as T;
  }

  /**
   * 请求成功后按规则持久化写入本地缓存（协商缓存同时保存 ETag 与 Last-Modified）。
   *
   * @template T - 响应业务数据类型
   * @param key - 请求唯一指纹键
   * @param rule - 生效缓存规则
   * @param headers - 响应头
   * @param data - 业务响应数据
   */
  applyLocalCache<T>(key: string, rule: CacheOptions | null, headers: AxiosHeaders, data: T): void {
    if (!rule?.strategy || rule.strategy === 'none') return;

    const entry: CacheValue = {
      data,
      expire: Date.now() + (rule.ttl || 0)
    };

    if (isHttpCacheStrategy(rule.strategy)) {
      if (headers['etag']) entry.etag = String(headers['etag']);
      if (headers['last-modified']) entry.lastModified = String(headers['last-modified']);
    }

    this.set(key, rule.strategy, entry);
  }
}

export const cacheRequest = new CacheRequest();
