<script lang="ts" setup>
defineOptions({ name: 'CommonPageCard' });

export interface PageCardProps {
  title?: string;
  subtitle?: string;
  maxWidth?: string;
  centered?: boolean;
}

withDefaults(defineProps<PageCardProps>(), {
  title: '',
  subtitle: '',
  maxWidth: '500px',
  centered: false
});
</script>

<template>
  <section class="page-card-wrapper">
    <div class="page-card" :class="{ 'is-centered': centered }" :style="{ maxWidth }">
      <header v-if="title || subtitle || $slots.header" class="card-header">
        <slot name="header">
          <h1 v-if="title" class="card-title">{{ title }}</h1>

          <p v-if="subtitle" class="card-subtitle">{{ subtitle }}</p>
        </slot>
      </header>

      <slot />
    </div>
  </section>
</template>

<style lang="scss" scoped>
.page-card-wrapper {
  display: flex;
  justify-content: center;
  width: 100%;
}

.page-card {
  width: 100%;
  padding: 20px 24px;
  color: var(--text-primary);
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  box-shadow: var(--shadow-card);

  @media (width <= 767px) {
    padding: 16px 14px;
  }
}

.is-centered {
  text-align: center;
}

.card-header {
  margin-bottom: 14px;
}

.card-title {
  @apply text-[var(--global-color)];

  margin: 0 0 6px;
  font-size: clamp(18px, 2.2vw, 22px);
  line-height: 1.3;
}

.card-subtitle {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-regular);
}
</style>
