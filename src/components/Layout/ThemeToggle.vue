<script lang="ts" setup>
defineOptions({ name: 'LayoutThemeToggle' });

import { useTheme } from '@/composables';

const { isDark, setThemeWithTransition } = useTheme();

const handleSelectLight = (event: MouseEvent) => {
  setThemeWithTransition('light', event);
};

const handleSelectDark = (event: MouseEvent) => {
  setThemeWithTransition('dark', event);
};
</script>

<template>
  <div class="theme-capsule" role="group" aria-label="明暗主题切换">
    <span class="capsule-thumb" :class="{ 'is-dark': isDark }" aria-hidden="true"></span>

    <button
      class="capsule-btn"
      :class="{ 'is-active': !isDark }"
      type="button"
      title="切换浅色主题"
      aria-label="浅色主题"
      :aria-pressed="!isDark"
      @click="handleSelectLight"
    >
      <svg
        class="theme-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="m6.34 17.66-1.41 1.41" />
        <path d="m19.07 4.93-1.41 1.41" />
      </svg>
    </button>

    <button
      class="capsule-btn"
      :class="{ 'is-active': isDark }"
      type="button"
      title="切换暗黑主题"
      aria-label="暗黑主题"
      :aria-pressed="isDark"
      @click="handleSelectDark"
    >
      <svg
        class="theme-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    </button>
  </div>
</template>

<style lang="scss" scoped>
.theme-capsule {
  position: relative;
  display: inline-grid;
  grid-template-columns: repeat(2, 1fr);
  align-items: center;
  width: 68px;
  height: 34px;
  padding: 3px;
  background: var(--bg-toggle-track);
  border: 1px solid var(--border-color);
  border-radius: 999px;

  @media (width <= 767px) {
    width: 88px;
    height: 44px;
    padding: 4px;
  }
}

.capsule-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: calc(50% - 3px);
  height: calc(100% - 6px);
  pointer-events: none;
  background: var(--bg-toggle-thumb);
  border-radius: 999px;
  box-shadow: var(--shadow-toggle-thumb);
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);

  @media (width <= 767px) {
    top: 4px;
    left: 4px;
    width: calc(50% - 4px);
    height: calc(100% - 8px);
  }
}

.capsule-thumb.is-dark {
  transform: translateX(100%);
}

.capsule-btn {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  padding: 0;
  color: var(--text-secondary);
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 999px;
  transition: color 0.15s ease;
}

.capsule-btn:hover {
  color: var(--text-primary);
}

.capsule-btn.is-active {
  color: #f59e0b;
}

.capsule-btn.is-active:last-child {
  color: #60a5fa;
}

.theme-icon {
  width: 15px;
  height: 15px;

  @media (width <= 767px) {
    width: 17px;
    height: 17px;
  }
}
</style>
