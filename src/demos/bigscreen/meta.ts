import type { DemoModuleDefinition } from '../types';

const bigscreenDemoModule: DemoModuleDefinition = {
  id: 'bigscreen',
  title: '数据可视化大屏',
  badge: 'Screen',
  order: 7,
  description:
    '全球算力与边缘节点实时监控大屏，含 ECharts 按需渲染、16:9 等比缩放、沉浸全屏与三端流式自适应',
  pages: [
    {
      path: 'compute-command',
      name: 'BigscreenComputeCommandDemo',
      title: '全球算力监控大屏',
      description:
        'AETHER GRID 全球算力指挥中心：5 组 ECharts 实时联动图表、离线节点拓扑飞线、1920×1080 等比缩放与沉浸全屏',
      component: () => import('./views/ComputeCommandDemo.vue')
    }
  ]
};

export default bigscreenDemoModule;
