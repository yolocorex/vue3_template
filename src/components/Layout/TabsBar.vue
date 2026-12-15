<script lang="ts" setup>
defineOptions({ name: 'LayoutTabsBar' });

import type { TabItem } from '@/store/tabs';
import { useTabsStore } from '@/store/tabs';

const router = useRouter();
const tabsStore = useTabsStore();

const scrollContainerRef = useTemplateRef<HTMLDivElement>('scrollContainerRef');

/** 原生拖拽重排状态 */
const dragFromIndex = ref<number | null>(null);
const dropTargetIndex = ref<number | null>(null);

/** 右键菜单状态 */
const contextMenuVisible = ref(false);
const contextMenuX = ref(0);
const contextMenuY = ref(0);
const contextMenuTab = ref<TabItem | null>(null);

const handleSelectTab = (tab: TabItem) => {
  if (tabsStore.activePath !== tab.fullPath) {
    void router.push(tab.fullPath);
  }
};

const handleCloseTab = (fullPath: string) => {
  const nextPath = tabsStore.closeTab(fullPath);
  if (nextPath) {
    void router.push(nextPath);
  }
};

/** 拖拽开始：固定页签禁止拖动 */
const handleDragStart = (index: number, tab: TabItem, event: DragEvent) => {
  if (tab.affix) {
    event.preventDefault();
    return;
  }
  dragFromIndex.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', tab.fullPath);
  }
};

/** 拖拽悬停：禁止落入固定页签位置 */
const handleDragOver = (index: number, tab: TabItem, event: DragEvent) => {
  if (dragFromIndex.value === null || tab.affix) return;
  event.preventDefault();
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move';
  }
  dropTargetIndex.value = index;
};

/** 放置落点：提交重排并复位拖拽指示器 */
const handleDrop = (toIndex: number) => {
  if (dragFromIndex.value !== null) {
    tabsStore.reorderTabs(dragFromIndex.value, toIndex);
  }
  dragFromIndex.value = null;
  dropTargetIndex.value = null;
};

const handleDragEnd = () => {
  dragFromIndex.value = null;
  dropTargetIndex.value = null;
};

/** 打开自定义右键菜单 */
const openContextMenu = (event: MouseEvent, tab: TabItem) => {
  contextMenuTab.value = tab;
  contextMenuX.value = event.clientX;
  contextMenuY.value = event.clientY;
  contextMenuVisible.value = true;
};

const closeContextMenu = () => {
  contextMenuVisible.value = false;
};

/** 右键操作 1：局部刷新目标页签（非激活页先跳转再刷新，保持其他页签缓存） */
const handleContextRefresh = async (fullPath: string) => {
  closeContextMenu();
  if (tabsStore.activePath !== fullPath) {
    await router.push(fullPath);
  }
  if (router.currentRoute.value.fullPath === fullPath) {
    await tabsStore.refreshTab(fullPath);
  }
};

/** 右键操作 2：关闭当前页签 */
const handleContextCloseCurrent = (fullPath: string) => {
  closeContextMenu();
  handleCloseTab(fullPath);
};

/** 右键操作 3：关闭其他页签 */
const handleContextCloseOthers = (fullPath: string) => {
  closeContextMenu();
  const nextPath = tabsStore.closeOtherTabs(fullPath);
  if (nextPath) {
    void router.push(nextPath);
  }
};

/** 右键操作 4：关闭左侧页签 */
const handleContextCloseLeft = (fullPath: string) => {
  closeContextMenu();
  const nextPath = tabsStore.closeLeftTabs(fullPath);
  if (nextPath) {
    void router.push(nextPath);
  }
};

/** 右键操作 5：关闭右侧页签 */
const handleContextCloseRight = (fullPath: string) => {
  closeContextMenu();
  const nextPath = tabsStore.closeRightTabs(fullPath);
  if (nextPath) {
    void router.push(nextPath);
  }
};

/** 右键操作 6：关闭全部非固定页签 */
const handleContextCloseAll = () => {
  closeContextMenu();
  const homePath = tabsStore.closeAllTabs();
  void router.push(homePath);
};

/** 页签栏横向滚轮与按钮滚动 */
const scrollTabsBy = (offset: number) => {
  scrollContainerRef.value?.scrollBy({ left: offset, behavior: 'smooth' });
};

const handleWheel = (event: WheelEvent) => {
  const el = scrollContainerRef.value;
  if (!el || el.scrollWidth <= el.clientWidth) return;
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    el.scrollLeft += event.deltaY;
  }
};

// 激活页签变更时自动滚动至可视区内
watch(
  () => tabsStore.activePath,
  async () => {
    await nextTick();
    const activeEl = scrollContainerRef.value?.querySelector<HTMLElement>('.tab-item.is-active');
    activeEl?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }
);
</script>

<template>
  <div class="tabs-bar" role="tablist" aria-label="已打开页面页签">
    <button class="scroll-btn" type="button" aria-label="向左滚动页签" @click="scrollTabsBy(-220)">
      ‹
    </button>

    <div ref="scrollContainerRef" class="tabs-scroll" @wheel.passive="handleWheel">
      <div
        v-for="(tab, index) in tabsStore.tabs"
        :key="tab.fullPath"
        class="tab-item"
        :class="{
          'is-active': tabsStore.activePath === tab.fullPath,
          'is-affix': tab.affix,
          'is-dragging': dragFromIndex === index,
          'is-drop-target': dropTargetIndex === index && dragFromIndex !== index
        }"
        role="tab"
        :aria-selected="tabsStore.activePath === tab.fullPath"
        :draggable="!tab.affix"
        @click="handleSelectTab(tab)"
        @contextmenu.prevent="openContextMenu($event, tab)"
        @dragstart="handleDragStart(index, tab, $event)"
        @dragover="handleDragOver(index, tab, $event)"
        @drop.prevent="handleDrop(index)"
        @dragend="handleDragEnd"
      >
        <span v-if="tab.affix" class="affix-dot" aria-hidden="true"></span>

        <span class="tab-title">{{ tab.title }}</span>

        <button
          v-if="!tab.affix"
          class="tab-close"
          type="button"
          :aria-label="`关闭 ${tab.title}`"
          @click.stop="handleCloseTab(tab.fullPath)"
        >
          ×
        </button>
      </div>
    </div>

    <button class="scroll-btn" type="button" aria-label="向右滚动页签" @click="scrollTabsBy(220)">
      ›
    </button>

    <LayoutTabContextMenu
      :visible="contextMenuVisible"
      :x="contextMenuX"
      :y="contextMenuY"
      :target-tab="contextMenuTab"
      @close="closeContextMenu"
      @refresh="handleContextRefresh"
      @close-current="handleContextCloseCurrent"
      @close-others="handleContextCloseOthers"
      @close-left="handleContextCloseLeft"
      @close-right="handleContextCloseRight"
      @close-all="handleContextCloseAll"
    />
  </div>
</template>

<style lang="scss" scoped>
.tabs-bar {
  display: flex;
  align-items: stretch;
  height: 36px;
  user-select: none;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-color);

  @media (width <= 767px) {
    height: 48px;
  }
}

.scroll-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  font-size: 16px;
  color: var(--text-regular);
  cursor: pointer;
  background: var(--bg-surface);
  border: none;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;

  @media (width <= 767px) {
    width: 44px;
    min-height: 44px;
    font-size: 18px;
  }
}

.scroll-btn:hover {
  color: var(--brand-primary);
  background: var(--bg-surface-muted);
}

.tabs-scroll {
  display: flex;
  flex: 1;
  gap: 6px;
  align-items: center;
  min-width: 0;
  padding: 0 8px;
  overflow-x: auto;
  scrollbar-width: none;
}

.tabs-scroll::-webkit-scrollbar {
  display: none;
}

.tab-item {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  gap: 5px;
  align-items: center;
  max-width: 196px;
  height: 26px;
  padding: 0 8px 0 10px;
  font-size: 12px;
  color: var(--text-regular);
  cursor: pointer;
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-color);
  border-radius: 5px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease,
    opacity 0.15s ease;

  @media (width <= 767px) {
    min-height: 40px;
    padding: 0 10px 0 12px;
    font-size: 13px;
  }
}

.tab-item:hover {
  color: var(--text-primary);
  background: var(--bg-surface-hover);
  border-color: var(--border-accent);
}

.tab-item.is-active {
  font-weight: 600;
  color: var(--brand-primary);
  background: var(--brand-primary-soft);
  border-color: var(--brand-primary);
}

.tab-item.is-dragging {
  opacity: 0.45;
}

.tab-item.is-drop-target {
  box-shadow: -3px 0 0 0 #409eff;
}

.affix-dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  background: #409eff;
  border-radius: 50%;
}

.tab-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tab-close {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  font-size: 15px;
  line-height: 1;
  color: inherit;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 50%;
  opacity: 0;
  transition:
    opacity 0.15s ease,
    background-color 0.15s ease;

  @media (hover: none) {
    width: 32px;
    height: 32px;
    opacity: 0.9;
  }
}

.tab-item:hover .tab-close,
.tab-item.is-active .tab-close {
  opacity: 1;
}

.tab-close:hover {
  color: #fff;
  background: #409eff;
}
</style>
