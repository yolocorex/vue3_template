<script lang="ts" setup>
defineOptions({ name: 'LayoutSidebarMenu' });

import { demoModules, prefetchDemoRoute } from '@/demos/registry';

interface SidebarMenuProps {
  collapsed: boolean;
  mobileOpen: boolean;
  width: number;
  minWidth: number;
  maxWidth: number;
  resizing: boolean;
  pendingPath?: string | null;
}

const props = withDefaults(defineProps<SidebarMenuProps>(), {
  pendingPath: null
});

const emit = defineEmits<{
  closeMobile: [];
  'update:width': [value: number];
  'update:resizing': [value: boolean];
  resetWidth: [];
}>();

const route = useRoute();
const router = useRouter();

/** 默认展开全部技术分组，便于开发者一眼浏览所有技术 Demo */
const expandedGroups = ref<Set<string>>(new Set(demoModules.map((mod) => mod.id)));

// 路由切换进入某技术模块时，确保其所属技术目录处于展开状态
watch(
  () => route.meta.groupId,
  (groupId) => {
    if (groupId && !expandedGroups.value.has(groupId)) {
      const next = new Set(expandedGroups.value);
      next.add(groupId);
      expandedGroups.value = next;
    }
  },
  { immediate: true }
);

const toggleGroup = (groupId: string) => {
  const next = new Set(expandedGroups.value);
  if (next.has(groupId)) {
    next.delete(groupId);
  } else {
    next.add(groupId);
  }
  expandedGroups.value = next;
};

const navigateTo = (targetPath: string) => {
  void router.push(targetPath);
  emit('closeMobile');
};

const handlePrefetch = (targetPath: string) => {
  prefetchDemoRoute(targetPath);
};

// ==============================================================================
// 桌面端侧边栏拖拽调宽逻辑（Pointer Events + 本地同步态 + 失焦/折叠自动释放）
// ==============================================================================
let isDragging = false;
let dragStartX = 0;
let dragStartWidth = 0;

const handlePointerMove = (event: PointerEvent) => {
  if (!isDragging) return;
  const deltaX = event.clientX - dragStartX;
  emit('update:width', dragStartWidth + deltaX);
};

const stopResize = () => {
  if (!isDragging) return;
  isDragging = false;
  emit('update:resizing', false);
  window.removeEventListener('pointermove', handlePointerMove);
  window.removeEventListener('pointerup', stopResize);
  window.removeEventListener('pointercancel', stopResize);
  window.removeEventListener('blur', stopResize);
  document.body.style.userSelect = '';
  document.body.style.cursor = '';
};

const handleResizeStart = (event: PointerEvent) => {
  if (props.collapsed || event.button !== 0) return;
  event.preventDefault();
  isDragging = true;
  dragStartX = event.clientX;
  dragStartWidth = props.width;

  emit('update:resizing', true);
  document.body.style.userSelect = 'none';
  document.body.style.cursor = 'col-resize';

  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', stopResize);
  window.addEventListener('pointercancel', stopResize);
  window.addEventListener('blur', stopResize);
};

watch(
  () => props.collapsed,
  (isCollapsed) => {
    if (isCollapsed) {
      stopResize();
    }
  }
);

const handleResizerKeydown = (event: KeyboardEvent) => {
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    emit('update:width', props.width - 16);
  } else if (event.key === 'ArrowRight') {
    event.preventDefault();
    emit('update:width', props.width + 16);
  } else if (event.key === 'Home') {
    event.preventDefault();
    emit('resetWidth');
  }
};

const sidebarInlineStyle = computed(() => ({
  '--sidebar-width': `${props.width}px`
}));

onBeforeUnmount(() => {
  stopResize();
});
</script>

<template>
  <div class="sidebar-shell" :class="{ 'is-collapsed': collapsed }">
    <div
      v-if="mobileOpen"
      class="sidebar-backdrop"
      aria-hidden="true"
      @click="emit('closeMobile')"
    ></div>

    <aside
      class="sidebar"
      :class="{
        'is-collapsed': collapsed,
        'is-mobile-open': mobileOpen,
        'is-resizing': resizing
      }"
      :style="sidebarInlineStyle"
      aria-label="技术示例菜单"
    >
      <div class="sidebar-brand">
        <button class="brand-btn" type="button" @click="navigateTo('/')">
          <span class="brand-mark">V3</span>
          <span class="brand-title">Vue3 技术基座</span>
        </button>

        <button
          class="mobile-close-btn"
          type="button"
          aria-label="关闭侧边菜单"
          @click="emit('closeMobile')"
        >
          ×
        </button>
      </div>

      <div class="sidebar-scroll">
        <button
          class="nav-item nav-home"
          :class="{ 'is-active': route.path === '/' }"
          type="button"
          @click="navigateTo('/')"
        >
          <span class="nav-dot"></span>
          <span class="nav-label">技术总览</span>
        </button>

        <div class="menu-section-title">技术示例目录</div>

        <div v-for="group in demoModules" :key="group.id" class="menu-group">
          <button
            class="group-header"
            :class="{ 'is-expanded': expandedGroups.has(group.id) }"
            type="button"
            :aria-expanded="expandedGroups.has(group.id)"
            @click="toggleGroup(group.id)"
          >
            <span class="group-left">
              <span class="group-badge">{{ group.badge }}</span>
              <span class="group-title">{{ group.title }}</span>
            </span>

            <span class="group-arrow" aria-hidden="true">▾</span>
          </button>

          <div v-show="expandedGroups.has(group.id)" class="group-children">
            <button
              v-for="page in group.pages"
              :key="page.fullPath"
              class="nav-item nav-child"
              :class="{
                'is-active': route.path === page.fullPath,
                'is-pending': pendingPath === page.fullPath && route.path !== page.fullPath
              }"
              type="button"
              @mouseenter="handlePrefetch(page.fullPath)"
              @focus="handlePrefetch(page.fullPath)"
              @click="navigateTo(page.fullPath)"
            >
              <span class="nav-label">{{ page.title }}</span>
              <span
                v-if="pendingPath === page.fullPath && route.path !== page.fullPath"
                class="pending-spinner"
                aria-hidden="true"
              ></span>
            </button>
          </div>
        </div>

        <div class="menu-section-title">账户与系统</div>

        <button
          class="nav-item"
          :class="{ 'is-active': route.path === '/profile' }"
          type="button"
          @click="navigateTo('/profile')"
        >
          <span class="nav-dot"></span>
          <span class="nav-label">个人中心</span>
        </button>
      </div>
    </aside>

    <div
      v-if="!collapsed"
      class="sidebar-resizer"
      :class="{ 'is-resizing': resizing }"
      role="separator"
      tabindex="0"
      aria-label="拖动调整侧边栏宽度（双击恢复默认宽度）"
      aria-orientation="vertical"
      :aria-valuenow="width"
      :aria-valuemin="minWidth"
      :aria-valuemax="maxWidth"
      title="拖动调整宽度，双击恢复默认"
      @pointerdown="handleResizeStart"
      @dblclick="emit('resetWidth')"
      @keydown="handleResizerKeydown"
    ></div>
  </div>
</template>

<style lang="scss" scoped>
.sidebar-shell {
  position: relative;
  flex-shrink: 0;
  height: 100%;

  @media (width <= 1023px) {
    width: 0;
    height: 0;
  }
}

.sidebar-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: none;
  background: rgb(0 0 0 / 45%);

  @media (width <= 1023px) {
    display: block;
  }
}

.sidebar {
  display: flex;
  flex-direction: column;
  width: var(--sidebar-width, 228px);
  height: 100%;
  overflow: hidden;
  color: #e5eaf3;
  background: var(--sidebar-bg);
  border-right: 1px solid var(--sidebar-border);
  transition:
    width 0.2s ease,
    transform 0.2s ease;

  @media (width <= 1023px) {
    position: fixed;
    top: 0;
    left: 0;
    z-index: 50;
    width: 268px;
    height: 100vh;
    height: 100dvh;
    transform: translateX(-100%);
  }
}

.sidebar.is-resizing {
  transition: none;
}

.sidebar.is-collapsed {
  @media (width >= 1024px) {
    width: 0;
    overflow: hidden;
    border-right: none;
  }
}

.sidebar.is-mobile-open {
  @media (width <= 1023px) {
    transform: translateX(0);
  }
}

.sidebar-resizer {
  position: absolute;
  top: 0;
  right: -3px;
  bottom: 0;
  z-index: 30;
  width: 6px;
  touch-action: none;
  cursor: col-resize;
  outline: none;

  @media (width <= 1023px) {
    display: none;
  }
}

.sidebar-resizer::after {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 2px;
  width: 2px;
  content: '';
  background: transparent;
  transition: background-color 0.15s ease;
}

.sidebar-resizer:hover::after,
.sidebar-resizer:focus-visible::after,
.sidebar-resizer.is-resizing::after {
  background: #409eff;
}

.sidebar-brand {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: 0 12px;
  border-bottom: 1px solid var(--sidebar-border);

  @media (width <= 1023px) {
    min-height: 52px;
  }
}

.brand-btn {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
  min-height: 38px;
  padding: 0;
  color: #fff;
  cursor: pointer;
  background: transparent;
  border: none;

  @media (width <= 1023px) {
    min-height: 44px;
  }
}

.brand-mark {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  background: #409eff;
  border-radius: 6px;
}

.brand-title {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
}

.mobile-close-btn {
  display: none;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  font-size: 22px;
  color: #c0c4cc;
  cursor: pointer;
  background: transparent;
  border: none;

  @media (width <= 1023px) {
    display: inline-flex;
  }
}

.sidebar-scroll {
  flex: 1;
  min-height: 0;
  padding: 8px 8px calc(16px + env(safe-area-inset-bottom));
  overflow: hidden auto;
  overscroll-behavior: contain;
}

.menu-section-title {
  padding: 10px 8px 4px;
  font-size: 11px;
  font-weight: 600;
  color: #7c879d;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.menu-group {
  margin-bottom: 2px;
}

.group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 36px;
  padding: 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: #cfd8e8;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 7px;
  transition: background-color 0.15s ease;

  @media (width <= 1023px) {
    min-height: 44px;
    font-size: 14px;
  }
}

.group-header:hover {
  background: rgb(255 255 255 / 6%);
}

.group-left {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.group-badge {
  flex-shrink: 0;
  padding: 2px 6px;
  font-size: 11px;
  font-weight: 600;
  color: #79bbff;
  background: rgb(64 158 255 / 16%);
  border-radius: 4px;
}

.group-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-arrow {
  flex-shrink: 0;
  font-size: 12px;
  color: #8b96ab;
  transform: rotate(-90deg);
  transition: transform 0.18s ease;
}

.group-header.is-expanded .group-arrow {
  transform: rotate(0deg);
}

.group-children {
  padding: 2px 0 4px 14px;
}

.nav-item {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  min-height: 34px;
  padding: 0 10px;
  font-size: 13px;
  color: #b4bfd4;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 7px;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;

  @media (width <= 1023px) {
    min-height: 44px;
    padding: 0 12px;
  }
}

.nav-item:hover {
  color: #fff;
  background: rgb(255 255 255 / 6%);
}

.nav-item.is-active {
  font-weight: 600;
  color: #fff;
  background: #409eff;
}

.nav-item.is-pending {
  color: #79bbff;
  background: rgb(64 158 255 / 14%);
}

.nav-child {
  justify-content: space-between;
  margin-top: 2px;
}

.nav-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  background: currentcolor;
  border-radius: 50%;
  opacity: 0.7;
}

.pending-spinner {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  border: 2px solid rgb(121 187 255 / 30%);
  border-top-color: #79bbff;
  border-radius: 50%;
  animation: nav-pending-spin 0.7s linear infinite;
}

@keyframes nav-pending-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
