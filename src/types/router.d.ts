import 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    /** 页面标题（同时用于页签、面包屑与 document.title） */
    title?: string;
    /** 是否需要登录鉴权（仅作前端 UX 引导，后端须独立鉴权） */
    requiresAuth?: boolean;
    /** 是否在多页签栏固定不可关闭（如首页概览） */
    affix?: boolean;
    /** 是否启用 KeepAlive 缓存，默认 true */
    keepAlive?: boolean;
    /** 是否不在页签栏展示（如登录页、404 页） */
    hideInTabs?: boolean;
    /** 所属技术模块目录 ID（用于侧边栏自动展开与定位） */
    groupId?: string;
    /** 所属技术模块目录标题（用于顶部面包屑二级展示） */
    groupTitle?: string;
    /** 页面技术概要说明 */
    description?: string;
  }
}
