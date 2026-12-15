import type { DemoModuleDefinition } from '../types';

const authDemoModule: DemoModuleDefinition = {
  id: 'auth',
  title: '安全鉴权',
  badge: 'Auth',
  order: 1,
  description: '内存短效 Access Token + HttpOnly Cookie 长效 Refresh Token + 并发 401 单飞刷新',
  pages: [
    {
      path: 'dual-token',
      name: 'AuthDualTokenDemo',
      title: '双 Token 无感刷新',
      description: '验证内存令牌注入、并发 401 单飞刷新重放与零 Storage 落盘安全基线',
      component: () => import('./views/DualTokenDemo.vue')
    }
  ]
};

export default authDemoModule;
