export const useLoadingStore = defineStore('loading', () => {
  /** 请求中的并发计数 */
  const activeRequests = ref(0);

  /** 业务显式手动开启的全局 Loading 标志（与网络请求计数独立，互不覆盖） */
  const manualLoading = ref(false);

  /** 全局 loading（任一来源活跃即显示） */
  const globalLoading = computed(() => manualLoading.value || activeRequests.value > 0);

  /** 是否正在 loading */
  const isLoading = computed(() => globalLoading.value);

  /** 开始网络请求 loading */
  const startLoading = () => {
    activeRequests.value += 1;
  };

  /** 结束网络请求 loading */
  const stopLoading = () => {
    activeRequests.value = Math.max(0, activeRequests.value - 1);
  };

  /** 手动显示 loading */
  const showLoading = () => {
    manualLoading.value = true;
  };

  /** 手动隐藏 loading */
  const hideLoading = () => {
    manualLoading.value = false;
  };

  /** 重置全部 loading 状态 */
  const resetLoading = () => {
    activeRequests.value = 0;
    manualLoading.value = false;
  };

  return {
    activeRequests,
    manualLoading,
    globalLoading,
    isLoading,
    startLoading,
    stopLoading,
    showLoading,
    hideLoading,
    resetLoading
  };
});
