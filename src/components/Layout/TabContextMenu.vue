<script lang="ts" setup>
defineOptions({ name: 'LayoutTabContextMenu' });

import type { TabItem } from '@/store/tabs';
import { useTabsStore } from '@/store/tabs';

interface TabContextMenuProps {
  visible: boolean;
  x: number;
  y: number;
  targetTab: TabItem | null;
}

const props = defineProps<TabContextMenuProps>();

const emit = defineEmits<{
  close: [];
  refresh: [fullPath: string];
  closeCurrent: [fullPath: string];
  closeOthers: [fullPath: string];
  closeLeft: [fullPath: string];
  closeRight: [fullPath: string];
  closeAll: [];
}>();

const tabsStore = useTabsStore();

/** 计算防视口溢出的菜单定位坐标 */
const menuStyle = computed(() => {
  const menuWidth = 176;
  const menuHeight = 256;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 720;

  const left = Math.min(Math.max(8, props.x), Math.max(8, viewportW - menuWidth - 8));
  const top = Math.min(Math.max(8, props.y), Math.max(8, viewportH - menuHeight - 8));

  return {
    left: `${left}px`,
    top: `${top}px`
  };
});

const targetPath = computed(() => props.targetTab?.fullPath ?? '');
const disableCloseCurrent = computed(() => !props.targetTab || props.targetTab.affix);
const disableCloseOthers = computed(
  () => !targetPath.value || !tabsStore.canCloseOthers(targetPath.value)
);
const disableCloseLeft = computed(
  () => !targetPath.value || !tabsStore.canCloseLeft(targetPath.value)
);
const disableCloseRight = computed(
  () => !targetPath.value || !tabsStore.canCloseRight(targetPath.value)
);
const disableCloseAll = computed(() => !tabsStore.canCloseAll());

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && props.visible) {
    emit('close');
  }
};

const handleDismiss = () => {
  if (props.visible) {
    emit('close');
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', handleDismiss);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('resize', handleDismiss);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible && targetTab"
      class="context-menu-overlay"
      @click="emit('close')"
      @contextmenu.prevent="emit('close')"
    >
      <ul
        class="context-menu"
        :style="menuStyle"
        role="menu"
        aria-label="页签右键操作菜单"
        @click.stop
      >
        <li role="none">
          <button
            class="menu-action"
            type="button"
            role="menuitem"
            @click="emit('refresh', targetTab.fullPath)"
          >
            刷新页面
          </button>
        </li>

        <li class="menu-divider" role="separator"></li>

        <li role="none">
          <button
            class="menu-action"
            type="button"
            role="menuitem"
            :disabled="disableCloseCurrent"
            @click="emit('closeCurrent', targetTab.fullPath)"
          >
            关闭页面
          </button>
        </li>

        <li role="none">
          <button
            class="menu-action"
            type="button"
            role="menuitem"
            :disabled="disableCloseOthers"
            @click="emit('closeOthers', targetTab.fullPath)"
          >
            关闭其他标签页
          </button>
        </li>

        <li role="none">
          <button
            class="menu-action"
            type="button"
            role="menuitem"
            :disabled="disableCloseLeft"
            @click="emit('closeLeft', targetTab.fullPath)"
          >
            关闭左侧标签页
          </button>
        </li>

        <li role="none">
          <button
            class="menu-action"
            type="button"
            role="menuitem"
            :disabled="disableCloseRight"
            @click="emit('closeRight', targetTab.fullPath)"
          >
            关闭右侧标签页
          </button>
        </li>

        <li class="menu-divider" role="separator"></li>

        <li role="none">
          <button
            class="menu-action is-danger"
            type="button"
            role="menuitem"
            :disabled="disableCloseAll"
            @click="emit('closeAll')"
          >
            关闭全部标签页
          </button>
        </li>
      </ul>
    </div>
  </Teleport>
</template>

<style lang="scss" scoped>
.context-menu-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
}

.context-menu {
  position: fixed;
  min-width: 172px;
  padding: 6px;
  margin: 0;
  list-style: none;
  background: var(--bg-elevated);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  box-shadow: var(--shadow-popup);
}

.menu-action {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 36px;
  padding: 0 12px;
  font-size: 13px;
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 6px;
  transition: background-color 0.12s ease;
}

.menu-action:hover:not(:disabled) {
  color: var(--brand-primary);
  background: var(--brand-primary-soft);
}

.menu-action.is-danger:hover:not(:disabled) {
  color: #f56c6c;
  background: var(--bg-danger-soft);
}

.menu-action:disabled {
  color: var(--text-muted);
  cursor: not-allowed;
}

.menu-divider {
  height: 1px;
  margin: 4px 0;
  background: var(--border-color-soft);
}
</style>
