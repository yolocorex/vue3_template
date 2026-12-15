/**
 * @module api/http/cacheRules
 * @description 路由级全局请求缓存规则声明表。
 *
 * 规则键格式为 `${method}${url}`（如 `'get/article/list'`）。
 * 静态路由在运行时以 O(1) 哈希表优先匹配，含 `:param` 的动态路由按声明顺序依次匹配。
 */

import type { CacheOptions } from './types';

export const cacheRules: Record<string, CacheOptions> = {
  // 'get/article/list': { strategy: 'session', ttl: 5 * 60 * 1000 },
  // 'get/article/info/detail': { strategy: 'session', ttl: 60 * 1000 },
  // 'get/article/:id': { strategy: 'memory', ttl: 60 * 1000 },
  // 'get/article/:slug': { strategy: 'memory', ttl: 60 * 1000, paramType: 'string' }
};
