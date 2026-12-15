<script lang="ts" setup>
defineOptions({ name: 'HomePage' });

import { demoModules, prefetchDemoRoute } from '@/demos/registry';

const router = useRouter();

const openDemo = (fullPath: string) => {
  void router.push(fullPath);
};

const handlePrefetchDemo = (fullPath: string) => {
  prefetchDemoRoute(fullPath);
};
</script>

<template>
  <div class="home-workbench">
    <section class="hero-card">
      <h1 class="hero-title">Vue 3 + TypeScript + Vite 技术示例基座</h1>
      <p class="hero-desc">
        所有技术 Demo
        按目录完全解耦（<code>src/demos/&lt;tech&gt;/</code>），支持新增即自动注册菜单与路由、多页签拖拽重排、悬浮关闭及右键刷新/批量关闭。
      </p>
    </section>

    <section class="modules-grid" aria-label="技术示例导航卡片">
      <article v-for="mod in demoModules" :key="mod.id" class="module-card">
        <div class="card-top">
          <span class="badge">{{ mod.badge }}</span>
          <span class="module-dir">src/demos/{{ mod.id }}/</span>
        </div>

        <h2 class="module-title">{{ mod.title }}</h2>
        <p class="module-desc">{{ mod.description }}</p>

        <div class="page-links">
          <button
            v-for="page in mod.pages"
            :key="page.fullPath"
            class="entry-btn"
            type="button"
            @mouseenter="handlePrefetchDemo(page.fullPath)"
            @focus="handlePrefetchDemo(page.fullPath)"
            @click="openDemo(page.fullPath)"
          >
            <span>{{ page.title }}</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </article>
    </section>
  </div>
</template>

<style lang="scss" scoped>
.home-workbench {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
}

.hero-card {
  padding: 14px 20px;
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: 10px;

  @media (width <= 767px) {
    padding: 14px;
  }
}

.hero-title {
  @apply text-[var(--global-color)];

  margin: 0 0 6px;
  font-size: clamp(18px, 2.4vw, 22px);
  line-height: 1.3;
}

.hero-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-regular);
}

.modules-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;

  @media (width <= 1439px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (width <= 1023px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (width <= 767px) {
    grid-template-columns: 1fr;
  }
}

.module-card {
  display: flex;
  flex-direction: column;
  padding: 14px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.module-card:hover {
  border-color: var(--border-accent);
  box-shadow: var(--shadow-card-hover);
}

.card-top {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.badge {
  padding: 2px 7px;
  font-size: 11px;
  font-weight: 600;
  color: var(--brand-primary);
  background: var(--brand-primary-soft);
  border-radius: 5px;
}

.module-dir {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  color: var(--text-secondary);
}

.module-title {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.module-desc {
  flex: 1;
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-regular);
}

.page-links {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.entry-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 36px;
  padding: 0 12px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  cursor: pointer;
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-color);
  border-radius: 7px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;

  @media (width <= 767px) {
    min-height: 44px;
    padding: 0 14px;
  }
}

.entry-btn:hover {
  color: var(--brand-primary);
  background: var(--bg-surface-hover);
  border-color: var(--border-accent);
}
</style>
