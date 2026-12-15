<script lang="ts" setup>
defineOptions({ name: 'UiResponsiveDemo' });

const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280);

const deviceTier = computed(() => {
  if (viewportWidth.value >= 1200) return 'PC 大屏 (>= 1200px)';
  if (viewportWidth.value >= 768) return '平板 / iPad (768px ~ 1199px)';
  return '手机移动端 (< 768px)';
});

const handleResize = () => {
  viewportWidth.value = window.innerWidth;
};

onMounted(() => {
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
});

const cards = [
  {
    title: '流式弹性容器',
    detail: '使用 width: 100% + max-width 替代固定超宽像素，杜绝小屏横向滚动条'
  },
  { title: '安全触控热区', detail: '移动端所有可点击按钮与导航链接最小高度 >= 44px' },
  { title: '自动注册组件', detail: 'src/components/ 自动按目录命名空间注册（如 CommonPageCard）' },
  { title: '多页签 KeepAlive', detail: '切换页签保留交互状态，右键刷新精准重建当前组件实例' }
];
</script>

<template>
  <CommonPageCard
    title="多端响应式与组件规范示例"
    subtitle="模块路径：src/demos/ui/ · 拖动浏览器窗口宽度实时观察 PC / 平板 / 手机三端自适应效果"
    max-width="100%"
  >
    <div class="viewport-banner">
      <span
        >当前视口宽度：<strong>{{ viewportWidth }}px</strong></span
      >
      <span
        >当前命中断点：<strong>{{ deviceTier }}</strong></span
      >
    </div>

    <div class="demo-grid">
      <article v-for="card in cards" :key="card.title" class="demo-tile">
        <h3 class="tile-title">{{ card.title }}</h3>
        <p class="tile-desc">{{ card.detail }}</p>
      </article>
    </div>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.viewport-banner {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  padding: 14px 16px;
  margin-bottom: 20px;
  font-size: 14px;
  color: var(--brand-primary);
  background: var(--brand-primary-soft);
  border: 1px solid var(--border-accent);
  border-radius: 8px;
}

.demo-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  @media (width <= 767px) {
    grid-template-columns: 1fr;
  }
}

.demo-tile {
  padding: 18px;
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-color);
  border-radius: 10px;
}

.tile-title {
  margin: 0 0 8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.tile-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-regular);
}
</style>
