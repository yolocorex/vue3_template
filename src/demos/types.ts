/**
 * @module demos/types
 * @description 技术 Demo 模块自描述契约定义。
 *
 * 架构红线：每个技术目录 `src/demos/<tech>/` 必须完全独立自包含，仅通过 `meta.ts`
 * 向注册中心暴露本协议对象，严禁跨技术目录相互导入，确保学习、维护与删减零耦合。
 */

import type { Component } from 'vue';

/** 单个技术 Demo 示例页面描述 */
export interface DemoPageDefinition {
  /** 模块内相对子路径（如 `'dual-token'`，注册后完整路径为 `/demos/<module.id>/<path>`） */
  path: string;
  /** 唯一路由名称，必须与页面组件的 `defineOptions({ name })` 保持严格一致以支持 KeepAlive */
  name: string;
  /** 菜单与多页签展示标题 */
  title: string;
  /** 示例核心学习点说明 */
  description: string;
  /** 路由懒加载工厂函数（严禁包裹 defineAsyncComponent） */
  component: () => Promise<Component>;
  /** 是否需要登录访问，默认 false */
  requiresAuth?: boolean;
  /** 是否启用多页签 KeepAlive 缓存，默认 true */
  keepAlive?: boolean;
}

/** 单个技术领域目录（对应左侧一级菜单分组） */
export interface DemoModuleDefinition {
  /** 技术目录唯一标识（需与文件夹名一致，如 `'auth'`、`'http'`、`'sse'`） */
  id: string;
  /** 左侧技术菜单标题 */
  title: string;
  /** 技术简短徽标（如 `'Auth'`、`'Axios'`、`'SSE'`、`'WS'`、`'UI'`） */
  badge: string;
  /** 菜单排序权重（升序排列） */
  order: number;
  /** 技术领域概要描述（用于首页概览卡片展示） */
  description: string;
  /** 该技术目录下的示例 Demo 页面列表 */
  pages: DemoPageDefinition[];
}

/** 注册中心解析后的完整页面条目（包含拼接后的绝对路由路径） */
export interface ResolvedDemoPage extends DemoPageDefinition {
  /** 绝对路由路径（如 `/demos/sse/fetch-stream`） */
  fullPath: string;
  /** 所属技术模块 ID */
  groupId: string;
  /** 所属技术模块标题 */
  groupTitle: string;
}

/** 注册中心解析后的完整技术菜单分组 */
export interface ResolvedDemoModule extends Omit<DemoModuleDefinition, 'pages'> {
  pages: ResolvedDemoPage[];
}
