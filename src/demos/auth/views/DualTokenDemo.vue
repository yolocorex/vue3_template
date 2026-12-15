<script lang="ts" setup>
defineOptions({ name: 'AuthDualTokenDemo' });

import { useUserStore } from '@/store/user';
import { useLocalLoading } from '@/composables';
import { config } from '@/config';
import api from '@/api';

const router = useRouter();
const userStore = useUserStore();
const { loading, withLoading } = useLocalLoading();

const mountedAt = ref(new Date().toLocaleTimeString());
const logs = ref<string[]>([]);

const appendLog = (msg: string) => {
  logs.value.unshift(`[${new Date().toLocaleTimeString()}] ${msg}`);
};

watch(
  () => [userStore.isAuthenticated, userStore.userInfo?.id] as const,
  ([auth, id], [prevAuth, prevId]) => {
    if ((prevAuth && !auth) || (prevId && id && prevId !== id)) {
      logs.value = [];
    }
  }
);

const tokenPreview = computed(() =>
  userStore.accessToken ? `${userStore.accessToken.slice(0, 14)}...（仅存内存）` : '未登录'
);

const handleQuickLogin = async () => {
  try {
    await withLoading(userStore.login({ username: 'jack', password: 'demo123456' }));
    appendLog('登录成功：已获取内存 Access Token，服务端已下发 HttpOnly Refresh Cookie');
  } catch (error) {
    appendLog(`登录失败：${error instanceof Error ? error.message : '未知错误'}`);
  }
};

const handleCallProtected = async () => {
  try {
    await withLoading(
      api.userApi.getCurrentProfile().then((res) => {
        appendLog(`受保护接口 200 · 服务端校验令牌前缀：${res.data.tokenPrefix}`);
      })
    );
  } catch (error) {
    appendLog(`受保护接口失败：${error instanceof Error ? error.message : '未知错误'}`);
  }
};

const handleConcurrent401 = async () => {
  try {
    await withLoading(
      (async () => {
        await api.userApi.mockExpireAccessToken();
        appendLog('已模拟服务端 Access Token 失效，同时发出 2 个并发受保护请求...');
        const [p1, p2] = await Promise.all([
          api.userApi.getCurrentProfile(),
          api.userApi.getProfileStats()
        ]);
        appendLog(
          `并发 401 单飞刷新成功：仅发 1 次 /auth/refresh，重放成功 (${p1.data.tokenPrefix} / ${p2.data.tokenPrefix})`
        );
      })()
    );
  } catch (error) {
    appendLog(`并发 401 刷新演练失败：${error instanceof Error ? error.message : '未知错误'}`);
  }
};

const handleLogout = async () => {
  try {
    await withLoading(userStore.logout());
    appendLog('已登出：清空内存令牌、HTTP 缓存、SSE/WS 连接并清除 HttpOnly Cookie');
  } catch (error) {
    appendLog(`登出异常：${error instanceof Error ? error.message : '未知错误'}`);
  }
};
</script>

<template>
  <CommonPageCard
    title="双 Token 安全鉴权示例"
    subtitle="模块路径：src/demos/auth/（完全独立，零跨 Demo 耦合）"
    max-width="100%"
  >
    <div class="meta-strip">
      <span>组件挂载时间（可用于验证页签 KeepAlive 与右键刷新）：{{ mountedAt }}</span>
      <span>当前内存令牌：{{ tokenPreview }}</span>
    </div>

    <div class="btn-row">
      <button
        v-if="!userStore.isAuthenticated"
        class="btn btn-primary"
        type="button"
        :disabled="loading"
        @click="handleQuickLogin"
      >
        一键演示登录
      </button>

      <button
        v-if="!userStore.isAuthenticated"
        class="btn btn-outline"
        type="button"
        @click="router.push('/login')"
      >
        前往登录页
      </button>

      <button
        v-if="userStore.isAuthenticated"
        class="btn btn-primary"
        type="button"
        :disabled="loading"
        @click="handleCallProtected"
      >
        请求受保护接口
      </button>

      <button
        v-if="userStore.isAuthenticated && config.ENABLE_AUTH_MOCK"
        class="btn btn-success"
        type="button"
        :disabled="loading"
        @click="handleConcurrent401"
      >
        模拟并发 401 单飞刷新
      </button>

      <button
        v-if="userStore.isAuthenticated"
        class="btn btn-danger"
        type="button"
        :disabled="loading"
        @click="handleLogout"
      >
        安全登出
      </button>
    </div>

    <div class="log-panel">
      <div class="log-title">执行追踪日志</div>
      <p v-if="logs.length === 0" class="log-empty">
        点击上方按钮可实测双 Token 鉴权、401 单飞刷新与零 Storage 落盘效果。
      </p>
      <ul v-else class="log-list">
        <li v-for="(item, idx) in logs" :key="idx">{{ item }}</li>
      </ul>
    </div>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.meta-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  padding: 12px 14px;
  margin-bottom: 18px;
  font-size: 13px;
  color: var(--text-regular);
  background: var(--bg-surface-muted);
  border-radius: 8px;
}

.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 20px;
}

.btn {
  min-height: 44px;
  padding: 0 18px;
  font-size: 14px;
  color: #fff;
  cursor: pointer;
  border: none;
  border-radius: 8px;
}

.btn-primary {
  background: #409eff;
}

.btn-success {
  background: #67c23a;
}

.btn-danger {
  background: #f56c6c;
}

.btn-outline {
  color: var(--text-primary);
  background: var(--bg-surface);
  border: 1px solid var(--border-input);
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.log-panel {
  padding: 14px 16px;
  background: #161b26;
  border-radius: 8px;
}

.log-title {
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 600;
  color: #8b96ab;
}

.log-empty {
  margin: 0;
  font-size: 13px;
  color: #a6b2c9;
}

.log-list {
  padding: 0;
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.7;
  color: #e5eaf3;
  list-style: none;
}
</style>
