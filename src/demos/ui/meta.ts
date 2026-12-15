import type { DemoModuleDefinition } from '../types';

const uiDemoModule: DemoModuleDefinition = {
  id: 'ui',
  title: '多端响应式与组件',
  badge: 'UI',
  order: 5,
  description: 'PC / 平板 / 移动端三端断点响应、unplugin-vue-components 自动注册与 UnoCSS 原子样式',
  pages: [
    {
      path: 'responsive-grid',
      name: 'UiResponsiveDemo',
      title: '多端断点与弹性栅格',
      description: '实时观测当前视口断点类型，示范无横向溢出的流式卡片与安全触控热区',
      component: () => import('./views/ResponsiveDemo.vue')
    }
  ]
};

export default uiDemoModule;
