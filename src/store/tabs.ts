/**
 * @module store/tabs
 * @description 企业级多页签工作台状态中心（Pinia Setup Store）。
 *
 * 核心能力与安全约束：
 * 1. 管理已打开页签集合（首页 `/` 固定 `affix: true` 锁定最左侧不可关闭，带 query/hash 时复用唯一首页页签）；
 * 2. 轻度持久化非敏感页签元数据至 `sessionStorage`，恢复时严格校验站内安全路径、白名单提取字段、去重并拒绝伪造 `affix`；
 * 3. 提供 `closeAuthTabs()` 供登出/401 失效时清除需鉴权页签与 KeepAlive 缓存，防止换号后跨用户数据残留；
 * 4. 支持拖拽重排、悬浮关闭与右键 6 项操作，联动 `<KeepAlive :include="cachedViews">` 实现局部无刷刷新。
 */

import type { RouteLocationNormalizedLoaded } from 'vue-router';
import { isSafeRedirect } from '@/utils';

/** 多页签单条数据结构 */
export interface TabItem {
  /** 唯一标识路径（含 query，对应 route.fullPath） */
  fullPath: string;
  /** 路由路径（不含 query，对应 route.path） */
  path: string;
  /** 路由与组件 name（必须与 defineOptions({ name }) 一致以精准控制 KeepAlive） */
  name: string;
  /** 页签展示标题 */
  title: string;
  /** 是否固定不可关闭 */
  affix: boolean;
  /** 是否加入 KeepAlive 缓存 */
  keepAlive: boolean;
  /** 是否为需鉴权页签（登出时统一清理以防跨用户 KeepAlive 泄露） */
  requiresAuth?: boolean;
  /** 可选所属技术目录标题 */
  groupTitle?: string;
}

const TABS_STORAGE_KEY = 'vue3_template_workbench_tabs_v1';
const MAX_PERSISTED_TABS = 24;

/** 固定首页默认页签定义 */
export const HOME_TAB: TabItem = {
  fullPath: '/',
  path: '/',
  name: 'HomePage',
  title: '技术总览',
  affix: true,
  keepAlive: true,
  requiresAuth: false
};

const isSafeTabPath = (value: unknown): value is string =>
  value === HOME_TAB.path || isSafeRedirect(value);

/** 从 sessionStorage 安全恢复非敏感页签元数据（严格白名单字段、站内路径校验、去重与禁用伪造 affix） */
const loadPersistedTabs = (): TabItem[] => {
  if (typeof sessionStorage === 'undefined') {
    return [{ ...HOME_TAB }];
  }
  try {
    const raw = sessionStorage.getItem(TABS_STORAGE_KEY);
    if (!raw) return [{ ...HOME_TAB }];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [{ ...HOME_TAB }];

    const seenPaths = new Set<string>([HOME_TAB.fullPath]);
    const restored: TabItem[] = [];

    for (const item of parsed) {
      if (restored.length >= MAX_PERSISTED_TABS) break;
      if (typeof item !== 'object' || item === null) continue;
      const record = item as Record<string, unknown>;
      const fullPath = record.fullPath;
      const path = record.path;
      const title = record.title;
      const name = typeof record.name === 'string' ? record.name : '';

      if (
        !isSafeTabPath(fullPath) ||
        !isSafeTabPath(path) ||
        typeof title !== 'string' ||
        title.trim().length === 0
      ) {
        continue;
      }

      // 首页由 HOME_TAB 独占固定，过滤重复路径及需鉴权页签的持久恢复
      if (path === HOME_TAB.path || seenPaths.has(fullPath) || record.requiresAuth === true) {
        continue;
      }

      seenPaths.add(fullPath);
      restored.push({
        fullPath,
        path,
        name,
        title: title.slice(0, 60),
        affix: false,
        keepAlive: record.keepAlive !== false,
        requiresAuth: false,
        groupTitle:
          typeof record.groupTitle === 'string' ? record.groupTitle.slice(0, 40) : undefined
      });
    }

    return [{ ...HOME_TAB }, ...restored];
  } catch {
    return [{ ...HOME_TAB }];
  }
};

export const useTabsStore = defineStore('tabs', () => {
  /** 已打开页签有序列表（固定页签始终排在最左侧） */
  const tabs = ref<TabItem[]>(loadPersistedTabs());

  /** 当前激活页签的 fullPath */
  const activePath = ref<string>(HOME_TAB.fullPath);

  /** 按 fullPath 维护的局部刷新版本号（递增可触发单页签组件真实卸载重建） */
  const refreshVersions = ref<Record<string, number>>({});

  /** 刷新瞬间临时踢出 KeepAlive 缓存的组件名 */
  const temporarilyExcludedName = ref<string | null>(null);

  /** 将当前非敏感页签元数据写入 sessionStorage（排除需鉴权页签防登出后残留） */
  const persistTabs = () => {
    if (typeof sessionStorage === 'undefined') return;
    try {
      const serializable = tabs.value
        .filter((t) => !t.requiresAuth)
        .map((t) => ({
          fullPath: t.fullPath,
          path: t.path,
          name: t.name,
          title: t.title,
          keepAlive: t.keepAlive,
          groupTitle: t.groupTitle
        }));
      sessionStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // 忽略隐私模式或配额受限异常
    }
  };

  /** 派生 KeepAlive 缓存组件名列表（自动剔除正在刷新的目标组件） */
  const cachedViews = computed<string[]>(() => {
    const names = new Set<string>();
    for (const tab of tabs.value) {
      if (tab.keepAlive && tab.name && tab.name !== temporarilyExcludedName.value) {
        names.add(tab.name);
      }
    }
    return Array.from(names);
  });

  /** 计算固定页签所占前缀数量，用于约束拖拽与批量关闭边界 */
  const affixCount = computed(() => tabs.value.filter((t) => t.affix).length);

  /**
   * 获取指定页签的唯一渲染 key（用于 `<component :is="Component" :key="..." />` 实现局部无刷刷新）。
   */
  const getTabRenderKey = (fullPath: string): string => {
    const version = refreshVersions.value[fullPath] ?? 0;
    return `${fullPath}__v${version}`;
  };

  /**
   * 路由切换后自动登记或激活页签（忽略标注 `hideInTabs: true` 的纯净页如登录/404）。
   */
  const addOrActivateTab = (route: RouteLocationNormalizedLoaded) => {
    if (route.meta.hideInTabs) return;

    const fullPath = route.fullPath;
    const path = route.path;
    const name = typeof route.name === 'string' ? route.name : '';
    const title = route.meta.title || name || path;
    const requiresAuth = Boolean(route.meta.requiresAuth);
    const isHomeRoute = path === HOME_TAB.path;
    const affix = isHomeRoute || Boolean(route.meta.affix);
    const keepAlive = route.meta.keepAlive !== false;

    // 首页路由（含带 query/hash 如 /?utm=1）复用唯一固定首页页签，防止派生多个不可关闭的重复首页
    const existing = isHomeRoute
      ? tabs.value.find((t) => t.path === HOME_TAB.path)
      : tabs.value.find((t) => t.fullPath === fullPath);

    if (existing) {
      if (isHomeRoute && existing.fullPath !== fullPath) {
        existing.fullPath = fullPath;
      }
      existing.title = title;
      existing.name = name || existing.name;
      existing.requiresAuth = requiresAuth;
      existing.groupTitle = route.meta.groupTitle;
      activePath.value = existing.fullPath;
      persistTabs();
      return;
    }

    const newTab: TabItem = {
      fullPath,
      path,
      name,
      title,
      affix,
      keepAlive,
      requiresAuth,
      groupTitle: route.meta.groupTitle
    };

    if (affix) {
      tabs.value.splice(affixCount.value, 0, newTab);
    } else {
      tabs.value.push(newTab);
    }

    activePath.value = fullPath;
    persistTabs();
  };

  /**
   * 拖拽重排页签顺序（严格保护固定页签：不可拖出固定区，也不可将普通页签插入固定区之前）。
   */
  const reorderTabs = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    if (fromIndex < 0 || fromIndex >= tabs.value.length) return;
    if (toIndex < 0 || toIndex >= tabs.value.length) return;

    const sourceTab = tabs.value[fromIndex];
    const targetTab = tabs.value[toIndex];
    if (!sourceTab || !targetTab) return;

    if (sourceTab.affix || targetTab.affix) return;

    const nextTabs = [...tabs.value];
    const [moved] = nextTabs.splice(fromIndex, 1);
    if (!moved) return;
    nextTabs.splice(toIndex, 0, moved);

    tabs.value = nextTabs;
    persistTabs();
  };

  /**
   * 局部刷新指定页签：先将其临时移出 KeepAlive 缓存并递增渲染版本号，下一帧仅在仍匹配当前排除名时恢复。
   */
  const refreshTab = async (targetPath: string): Promise<void> => {
    const target = tabs.value.find((t) => t.fullPath === targetPath);
    if (!target) return;

    const excluded = target.name || null;
    temporarilyExcludedName.value = excluded;
    refreshVersions.value[targetPath] = (refreshVersions.value[targetPath] ?? 0) + 1;

    await nextTick();
    if (temporarilyExcludedName.value === excluded) {
      temporarilyExcludedName.value = null;
    }
  };

  /**
   * 关闭单个非固定页签；若关闭的是当前激活页，按“优先右侧 → 其次左侧 → 首页”返回下一跳目标路径。
   */
  const closeTab = (targetPath: string): string | null => {
    const index = tabs.value.findIndex((t) => t.fullPath === targetPath);
    if (index === -1) return null;

    const target = tabs.value[index];
    if (!target || target.affix) return null;

    const isClosingActive = activePath.value === targetPath;
    tabs.value.splice(index, 1);
    delete refreshVersions.value[targetPath];
    persistTabs();

    if (!isClosingActive) return null;

    const fallback = tabs.value[index] ?? tabs.value[index - 1] ?? tabs.value[0] ?? HOME_TAB;
    activePath.value = fallback.fullPath;
    return fallback.fullPath;
  };

  /**
   * 关闭全部需鉴权的页签并清除其 KeepAlive 缓存与刷新版本号（登出 / 401 失效时调用，防跨用户数据残留）。
   */
  const closeAuthTabs = (): void => {
    const removed = tabs.value.filter((t) => t.requiresAuth && !t.affix);
    if (removed.length === 0) return;

    const removedPaths = new Set(removed.map((t) => t.fullPath));
    tabs.value = tabs.value.filter((t) => !removedPaths.has(t.fullPath));

    for (const key of removedPaths) {
      delete refreshVersions.value[key];
    }

    if (removedPaths.has(activePath.value)) {
      const home = tabs.value[0] ?? HOME_TAB;
      activePath.value = home.fullPath;
    }
    persistTabs();
  };

  /**
   * 关闭除目标页签与固定页签外的全部其他页签。
   */
  const closeOtherTabs = (targetPath: string): string | null => {
    if (!tabs.value.some((t) => t.fullPath === targetPath)) {
      return null;
    }

    const kept = tabs.value.filter((t) => t.affix || t.fullPath === targetPath);
    const keptSet = new Set(kept.map((t) => t.fullPath));

    for (const key of Object.keys(refreshVersions.value)) {
      if (!keptSet.has(key)) delete refreshVersions.value[key];
    }

    tabs.value = kept.length > 0 ? kept : [{ ...HOME_TAB }];
    persistTabs();

    if (!keptSet.has(activePath.value)) {
      activePath.value = targetPath;
      return targetPath;
    }
    return null;
  };

  /**
   * 关闭目标页签左侧全部非固定页签。
   */
  const closeLeftTabs = (targetPath: string): string | null => {
    const index = tabs.value.findIndex((t) => t.fullPath === targetPath);
    if (index <= 0) return null;

    const kept = tabs.value.filter((t, i) => i >= index || t.affix);
    const keptSet = new Set(kept.map((t) => t.fullPath));
    for (const key of Object.keys(refreshVersions.value)) {
      if (!keptSet.has(key)) delete refreshVersions.value[key];
    }

    tabs.value = kept;
    persistTabs();

    if (!keptSet.has(activePath.value)) {
      activePath.value = targetPath;
      return targetPath;
    }
    return null;
  };

  /**
   * 关闭目标页签右侧全部非固定页签。
   */
  const closeRightTabs = (targetPath: string): string | null => {
    const index = tabs.value.findIndex((t) => t.fullPath === targetPath);
    if (index === -1 || index >= tabs.value.length - 1) return null;

    const kept = tabs.value.filter((t, i) => i <= index || t.affix);
    const keptSet = new Set(kept.map((t) => t.fullPath));
    for (const key of Object.keys(refreshVersions.value)) {
      if (!keptSet.has(key)) delete refreshVersions.value[key];
    }

    tabs.value = kept;
    persistTabs();

    if (!keptSet.has(activePath.value)) {
      activePath.value = targetPath;
      return targetPath;
    }
    return null;
  };

  /**
   * 关闭全部非固定页签，仅保留固定首页并回跳 `/` 。
   */
  const closeAllTabs = (): string => {
    const kept = tabs.value.filter((t) => t.affix);
    tabs.value = kept.length > 0 ? kept : [{ ...HOME_TAB }];
    refreshVersions.value = {};
    activePath.value = HOME_TAB.fullPath;
    persistTabs();
    return HOME_TAB.fullPath;
  };

  /** 判断指定页签左侧是否存在可关闭的非固定页签 */
  const canCloseLeft = (targetPath: string): boolean => {
    const index = tabs.value.findIndex((t) => t.fullPath === targetPath);
    if (index <= 0) return false;
    return tabs.value.slice(0, index).some((t) => !t.affix);
  };

  /** 判断指定页签右侧是否存在可关闭的非固定页签 */
  const canCloseRight = (targetPath: string): boolean => {
    const index = tabs.value.findIndex((t) => t.fullPath === targetPath);
    if (index === -1 || index >= tabs.value.length - 1) return false;
    return tabs.value.slice(index + 1).some((t) => !t.affix);
  };

  /** 判断除目标页签与固定页签外是否还有其他可关闭页签 */
  const canCloseOthers = (targetPath: string): boolean =>
    tabs.value.some((t) => !t.affix && t.fullPath !== targetPath);

  /** 判断是否存在任意可关闭页签 */
  const canCloseAll = (): boolean => tabs.value.some((t) => !t.affix);

  return {
    tabs,
    activePath,
    cachedViews,
    affixCount,
    getTabRenderKey,
    addOrActivateTab,
    reorderTabs,
    refreshTab,
    closeTab,
    closeAuthTabs,
    closeOtherTabs,
    closeLeftTabs,
    closeRightTabs,
    closeAllTabs,
    canCloseLeft,
    canCloseRight,
    canCloseOthers,
    canCloseAll
  };
});
