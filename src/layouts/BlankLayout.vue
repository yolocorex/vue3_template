<script lang="ts" setup>
defineOptions({ name: 'BlankLayout' });
</script>

<template>
  <div class="blank-layout">
    <div class="blank-theme-corner">
      <LayoutThemeToggle />
    </div>

    <main class="blank-main">
      <router-view />
    </main>
  </div>
</template>

<style lang="scss" scoped>
.blank-layout {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: 24px 16px calc(24px + env(safe-area-inset-bottom));
  background: var(--bg-blank);
}

.blank-theme-corner {
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 20;
}

.blank-main {
  width: 100%;
  max-width: 1200px;
}
</style>
