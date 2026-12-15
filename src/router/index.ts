import type { RouteRecordRaw } from 'vue-router';
import { createWebHistory, createRouter } from 'vue-router';
import { useUserStore } from '@/store/user';
import { demoRoutes } from '@/demos/registry';
import { config } from '@/config';
import { isSafeRedirect } from '@/utils';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/layouts/DefaultLayout.vue'),
    children: [
      {
        path: '',
        name: 'HomePage',
        component: () => import('@/pages/Home/index.vue'),
        meta: {
          title: '技术总览',
          affix: true,
          keepAlive: true
        }
      },
      ...demoRoutes,
      {
        path: 'profile',
        name: 'ProfilePage',
        component: () => import('@/pages/Profile/index.vue'),
        meta: {
          title: '个人中心',
          requiresAuth: true,
          keepAlive: true
        }
      }
    ]
  },
  {
    path: '/',
    component: () => import('@/layouts/BlankLayout.vue'),
    children: [
      {
        path: 'login',
        name: 'LoginPage',
        component: () => import('@/pages/Login/index.vue'),
        meta: {
          title: '登录',
          hideInTabs: true
        }
      },
      {
        path: ':pathMatch(.*)*',
        name: 'NotFoundPage',
        component: () => import('@/pages/NotFound/index.vue'),
        meta: {
          title: '页面未找到',
          hideInTabs: true
        }
      }
    ]
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

// 全局前置路由守卫（仅作前端 UX 引导，后端须独立鉴权防越权）
router.beforeEach(async (to) => {
  const userStore = useUserStore();

  // 内存 accessToken 在页面刷新后会清空，首屏访问受保护页或登录页时尝试静默用 HttpOnly Cookie 恢复会话
  if (
    !userStore.isAuthenticated &&
    !userStore.sessionChecked &&
    (to.meta.requiresAuth || to.path === '/login')
  ) {
    await userStore.restoreSession();
  }

  if (to.meta.requiresAuth && !userStore.isAuthenticated) {
    return {
      path: '/login',
      query: { redirect: to.fullPath }
    };
  }

  if (to.path === '/login' && userStore.isAuthenticated) {
    const redirect = to.query.redirect;
    return isSafeRedirect(redirect) ? redirect : '/';
  }

  return true;
});

// 全局后置路由守卫
router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} - ${config.APP_TITLE}` : config.APP_TITLE;
});

export default router;
