import type { DemoModuleDefinition } from '../types';

const httpDemoModule: DemoModuleDefinition = {
  id: 'http',
  title: 'HTTP 请求封装',
  badge: 'Axios',
  order: 2,
  description: '依赖注入低耦合 Axios、LRU 多级缓存、确定性防重取消、结构化 HttpError 与 Loading',
  pages: [
    {
      path: 'request-features',
      name: 'HttpRequestFeatureDemo',
      title: '缓存、取消与错误处理',
      description:
        '交互式体验内存 LRU 缓存、stableSerialize 请求指纹、结构化 HttpError 与局部 Loading',
      component: () => import('./views/RequestFeatureDemo.vue')
    }
  ]
};

export default httpDemoModule;
