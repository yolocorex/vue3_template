import type { DemoModuleDefinition } from '../types';

const sseDemoModule: DemoModuleDefinition = {
  id: 'sse',
  title: 'SSE 流式通信',
  badge: 'SSE',
  order: 3,
  description: '基于 Fetch ReadableStream 的 POST 流式输出、WHATWG 解析、断点续传与 401 自动续期',
  pages: [
    {
      path: 'fetch-stream',
      name: 'SseFetchStreamDemo',
      title: 'Fetch SSE 流式推流',
      description: '开箱实测 POST JSON 流式打字机效果、Last-Event-ID 断点记录与主动中止',
      component: () => import('./views/FetchSseDemo.vue')
    }
  ]
};

export default sseDemoModule;
