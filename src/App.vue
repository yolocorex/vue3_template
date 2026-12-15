<script lang="ts" setup>
import { useAutoCancelRequests } from '@/composables';
import { useLoadingStore } from '@/store/loading';

useAutoCancelRequests();
const loadingStore = useLoadingStore();
</script>

<template>
  <div class="app-root" v-loading.fullscreen.lock="loadingStore.globalLoading">
    <router-view />
  </div>
</template>

<style lang="scss" scoped>
.app-root {
  min-height: 100vh;
  min-height: 100dvh;
}
</style>
