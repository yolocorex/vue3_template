import type { DemoModuleDefinition } from '../types';

const websocketDemoModule: DemoModuleDefinition = {
  id: 'websocket',
  title: 'WebSocket 通信',
  badge: 'WS',
  order: 4,
  description: '有限状态机、首包 AUTH 帧鉴权、心跳假死检测、Jitter 指数退避与频道订阅隔离',
  pages: [
    {
      path: 'realtime-client',
      name: 'WebSocketRealtimeDemo',
      title: '长连接与订阅隔离',
      description:
        '交互式演练 RetryStrategy 随机抖动退避、SubscriptionManager 回调异常隔离与连接态管理',
      component: () => import('./views/WebSocketDemo.vue')
    }
  ]
};

export default websocketDemoModule;
