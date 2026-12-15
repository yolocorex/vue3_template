/**
 * @module demos/registry
 * @description 基于 Vite `import.meta.glob` 的技术 Demo 模块自动发现与注册中心。
 *
 * 新增技术目录时仅需创建 `src/demos/<tech>/meta.ts` 与 `views/*.vue`，
 * 无需手动修改路由表或侧边栏菜单，彻底消除跨模块耦合。
 */

import type { RouteRecordRaw } from 'vue-router';
import type { DemoModuleDefinition, ResolvedDemoModule, ResolvedDemoPage } from './types';

interface DemoMetaModule {
  default: DemoModuleDefinition;
}

// 同步扫描所有一级技术目录下的 meta.ts 自描述文件（业务页面本体仍按路由懒加载拆包）
const metaModules = import.meta.glob<DemoMetaModule>('./*/meta.ts', { eager: true });

/** 已解析并按 order 排序的全部技术 Demo 菜单分组 */
export const demoModules: ResolvedDemoModule[] = Object.values(metaModules)
  .map((mod) => mod.default)
  .filter((item): item is DemoModuleDefinition => Boolean(item && item.id))
  .sort((a, b) => a.order - b.order)
  .map((moduleDef) => {
    const pages: ResolvedDemoPage[] = moduleDef.pages.map((page) => {
      const cleanSubPath = page.path.replace(/^\/+/, '');
      return {
        ...page,
        fullPath: `/demos/${moduleDef.id}/${cleanSubPath}`,
        groupId: moduleDef.id,
        groupTitle: moduleDef.title
      };
    });

    return {
      id: moduleDef.id,
      title: moduleDef.title,
      badge: moduleDef.badge,
      order: moduleDef.order,
      description: moduleDef.description,
      pages
    };
  });

/** 自动生成的全部技术 Demo Vue Router 子路由列表（挂载于 DefaultLayout 下） */
export const demoRoutes: RouteRecordRaw[] = demoModules.flatMap((moduleDef) =>
  moduleDef.pages.map(
    (page): RouteRecordRaw => ({
      path: page.fullPath.replace(/^\/+/, ''),
      name: page.name,
      component: page.component,
      meta: {
        title: page.title,
        requiresAuth: page.requiresAuth ?? false,
        keepAlive: page.keepAlive ?? true,
        groupId: page.groupId,
        groupTitle: page.groupTitle,
        description: page.description
      }
    })
  )
);

/** 根据技术模块 ID 快速查询模块定义 */
export const getDemoModuleById = (id: string): ResolvedDemoModule | undefined =>
  demoModules.find((item) => item.id === id);

const prefetchedPaths = new Set<string>();
const demoPageByPath = new Map<string, ResolvedDemoPage>(
  demoModules.flatMap((mod) => mod.pages.map((page) => [page.fullPath, page] as const))
);

/** 静默预热指定 Demo 路由组件 chunk（幂等缓存，供侧边栏与首页悬停预加载） */
export const prefetchDemoRoute = (fullPath: string): void => {
  if (prefetchedPaths.has(fullPath)) return;
  const target = demoPageByPath.get(fullPath);
  if (!target) return;

  prefetchedPaths.add(fullPath);
  void target.component().catch(() => {
    prefetchedPaths.delete(fullPath);
  });
};
