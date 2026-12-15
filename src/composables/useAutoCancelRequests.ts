import { cancelRequest } from '@/api/http/cancel';

/**
 * 路由切换时自动取消上一个页面仍在 pending 中的请求
 */
export function useAutoCancelRequests() {
  const route = useRoute();

  watch(
    () => route.fullPath,
    () => {
      cancelRequest.cancelPendingRequests();
    }
  );
}
