<script lang="ts" setup>
defineOptions({ name: 'DefaultLayout' });

import { useRouteProgress } from '@/composables';
import { useTabsStore } from '@/store/tabs';
import { useUserStore } from '@/store/user';

const SIDEBAR_WIDTH_STORAGE_KEY = 'vue3_template_sidebar_width_v1';
const SIDEBAR_DEFAULT_WIDTH = 228;
const SIDEBAR_MIN_WIDTH = 180;
const SIDEBAR_MAX_WIDTH = 420;
const MIN_MAIN_WIDTH = 360;

const clampSidebarWidth = (raw: number, viewportWidth?: number): number => {
  const currentViewport =
    viewportWidth ??
    (typeof window !== 'undefined' ? window.innerWidth : SIDEBAR_MAX_WIDTH + MIN_MAIN_WIDTH);
  // 移动端/平板采用抽屉模式，不因窄屏临时覆盖桌面侧边栏偏好宽度
  const viewportLimit =
    currentViewport >= 1024
      ? Math.max(SIDEBAR_MIN_WIDTH, currentViewport - MIN_MAIN_WIDTH)
      : SIDEBAR_MAX_WIDTH;
  const maxAllowed = Math.min(SIDEBAR_MAX_WIDTH, viewportLimit);
  return Math.round(Math.min(maxAllowed, Math.max(SIDEBAR_MIN_WIDTH, raw)));
};

const loadPersistedSidebarWidth = (): number => {
  if (typeof localStorage === 'undefined') return SIDEBAR_DEFAULT_WIDTH;
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
    if (!raw) return SIDEBAR_DEFAULT_WIDTH;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return SIDEBAR_DEFAULT_WIDTH;
    return clampSidebarWidth(parsed);
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
};

const route = useRoute();
const router = useRouter();
const tabsStore = useTabsStore();
const userStore = useUserStore();
const { isNavigating, pendingPath } = useRouteProgress();

const sidebarCollapsed = ref(false);
const mobileMenuOpen = ref(false);
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1440);
const preferredSidebarWidth = ref<number>(loadPersistedSidebarWidth());
const sidebarWidth = computed(() =>
  clampSidebarWidth(preferredSidebarWidth.value, viewportWidth.value)
);
const isResizingSidebar = ref(false);
const mainScrollRef = ref<HTMLElement | null>(null);

// 路由变更时自动登记或激活页签，并将主体独立滚动区回到顶部
watch(
  () => route.fullPath,
  () => {
    tabsStore.addOrActivateTab(route);
    if (mainScrollRef.value) {
      mainScrollRef.value.scrollTop = 0;
    }
  },
  { immediate: true }
);

const handleUpdateSidebarWidth = (nextWidth: number) => {
  const clamped = clampSidebarWidth(nextWidth, viewportWidth.value);
  preferredSidebarWidth.value = clamped;
  try {
    localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(clamped));
  } catch {
    // 忽略隐私模式或存储受限异常
  }
};

const handleResetSidebarWidth = () => {
  handleUpdateSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
};

const handleWindowResize = () => {
  viewportWidth.value = window.innerWidth;
};

onMounted(() => {
  window.addEventListener('resize', handleWindowResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleWindowResize);
});

const handleToggleSidebar = () => {
  if (typeof window !== 'undefined' && window.innerWidth <= 1023) {
    mobileMenuOpen.value = !mobileMenuOpen.value;
    return;
  }
  sidebarCollapsed.value = !sidebarCollapsed.value;
};

const handleAuthClick = () => {
  if (userStore.isAuthenticated) {
    void router.push('/profile');
  } else {
    void router.push({ path: '/login', query: { redirect: route.fullPath } });
  }
};
</script>

<template>
  <div class="workbench-layout">
    <LayoutSidebarMenu
      :collapsed="sidebarCollapsed"
      :mobile-open="mobileMenuOpen"
      :width="sidebarWidth"
      :min-width="SIDEBAR_MIN_WIDTH"
      :max-width="SIDEBAR_MAX_WIDTH"
      :resizing="isResizingSidebar"
      :pending-path="pendingPath"
      @close-mobile="mobileMenuOpen = false"
      @update:width="handleUpdateSidebarWidth"
      @update:resizing="isResizingSidebar = $event"
      @reset-width="handleResetSidebarWidth"
    />

    <div class="workbench-body">
      <div
        v-if="isNavigating"
        class="route-progress-bar"
        role="progressbar"
        aria-label="页面加载中"
      ></div>

      <header class="top-header">
        <div class="header-left">
          <button
            class="toggle-btn"
            type="button"
            aria-label="切换菜单导航"
            @click="handleToggleSidebar"
          >
            ☰
          </button>

          <LayoutBreadcrumbNav />
        </div>

        <div class="header-right">
          <LayoutThemeToggle />

          <button class="auth-btn" type="button" @click="handleAuthClick">
            {{ userStore.isAuthenticated ? userStore.userInfo?.username || '已登录' : '登录' }}
          </button>
        </div>
      </header>

      <div class="fixed-tabs-wrap">
        <LayoutTabsBar />
      </div>

      <div ref="mainScrollRef" class="workbench-scroll">
        <main class="workbench-main">
          <router-view v-slot="{ Component, route: currentRoute }">
            <KeepAlive :include="tabsStore.cachedViews">
              <component :is="Component" :key="tabsStore.getTabRenderKey(currentRoute.fullPath)" />
            </KeepAlive>
          </router-view>
        </main>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.workbench-layout {
  display: flex;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg-page);
}

.workbench-body {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}

.route-progress-bar {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 40;
  height: 3px;
  pointer-events: none;
  background: linear-gradient(90deg, #409eff 0%, #22d3ee 50%, #409eff 100%);
  background-size: 200% 100%;
  animation: route-progress-slide 1s linear infinite;
}

.top-header {
  position: relative;
  z-index: 20;
  display: flex;
  flex-shrink: 0;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: 0 16px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-color);

  @media (width <= 767px) {
    min-height: 52px;
    padding: 0 10px;
  }
}

.fixed-tabs-wrap {
  position: relative;
  z-index: 15;
  flex-shrink: 0;
}

.header-left {
  display: flex;
  flex: 1;
  gap: 10px;
  align-items: center;
  min-width: 0;
}

.toggle-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  min-height: 34px;
  font-size: 16px;
  color: var(--text-primary);
  cursor: pointer;
  background: transparent;
  border: 1px solid var(--border-color);
  border-radius: 7px;
  transition:
    color 0.15s ease,
    border-color 0.15s ease;

  @media (width <= 767px) {
    min-width: 44px;
    min-height: 44px;
    font-size: 18px;
  }
}

.toggle-btn:hover {
  color: var(--brand-primary);
  border-color: var(--brand-primary);
}

.header-right {
  display: flex;
  flex-shrink: 0;
  gap: 8px;
  align-items: center;
}

.auth-btn {
  min-height: 34px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: var(--brand-primary);
  cursor: pointer;
  background: var(--brand-primary-soft);
  border: 1px solid var(--border-accent);
  border-radius: 7px;
  transition: background-color 0.15s ease;

  @media (width <= 767px) {
    min-height: 44px;
    padding: 0 14px;
  }
}

.auth-btn:hover {
  color: #fff;
  background: var(--brand-primary);
}

.workbench-scroll {
  flex: 1;
  min-height: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
}

.workbench-main {
  width: 100%;
  max-width: none;
  padding: 12px 16px calc(16px + env(safe-area-inset-bottom));

  @media (width <= 1199px) {
    padding: 12px 12px calc(16px + env(safe-area-inset-bottom));
  }

  @media (width <= 767px) {
    padding: 10px 10px calc(14px + env(safe-area-inset-bottom));
  }
}

@keyframes route-progress-slide {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}
</style>
