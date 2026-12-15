<script lang="ts" setup>
defineOptions({ name: 'LayoutBreadcrumbNav' });

interface BreadcrumbItem {
  label: string;
  to?: string;
}

const route = useRoute();

const items = computed<BreadcrumbItem[]>(() => {
  const result: BreadcrumbItem[] = [];

  if (route.path === '/') {
    result.push({ label: route.meta.title || '技术总览' });
    return result;
  }

  result.push({ label: '技术总览', to: '/' });

  if (route.meta.groupTitle) {
    result.push({ label: route.meta.groupTitle });
  }

  const currentTitle =
    route.meta.title || (typeof route.name === 'string' ? route.name : route.path);
  result.push({ label: currentTitle });

  return result;
});
</script>

<template>
  <nav class="breadcrumb-nav" aria-label="面包屑导航">
    <ol class="breadcrumb-list">
      <li v-for="(item, index) in items" :key="`${item.label}-${index}`" class="breadcrumb-item">
        <router-link v-if="item.to" class="breadcrumb-link" :to="item.to">
          {{ item.label }}
        </router-link>

        <span v-else class="breadcrumb-text" :class="{ 'is-current': index === items.length - 1 }">
          {{ item.label }}
        </span>

        <span v-if="index < items.length - 1" class="breadcrumb-sep" aria-hidden="true">/</span>
      </li>
    </ol>
  </nav>
</template>

<style lang="scss" scoped>
.breadcrumb-nav {
  min-width: 0;
  overflow: hidden;
}

.breadcrumb-list {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  align-items: center;
  padding: 0;
  margin: 0;
  overflow: hidden;
  list-style: none;
}

.breadcrumb-item {
  display: inline-flex;
  flex-shrink: 1;
  gap: 6px;
  align-items: center;
  min-width: 0;
  font-size: 14px;
  white-space: nowrap;

  @media (width <= 767px) {
    font-size: 13px;
  }
}

.breadcrumb-link {
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-regular);
  text-decoration: none;
  transition: color 0.15s ease;
}

.breadcrumb-link:hover {
  color: var(--brand-primary);
}

.breadcrumb-text {
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-secondary);
}

.breadcrumb-text.is-current {
  font-weight: 600;
  color: var(--text-primary);
}

.breadcrumb-sep {
  color: var(--text-muted);
  user-select: none;
}
</style>
