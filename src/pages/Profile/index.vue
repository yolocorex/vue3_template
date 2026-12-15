<script lang="ts" setup>
defineOptions({ name: 'ProfilePage' });

import { useUserStore } from '@/store/user';
import { useLocalLoading } from '@/composables';
import { config } from '@/config';
import api from '@/api';

const router = useRouter();
const userStore = useUserStore();
const { loading, withLoading } = useLocalLoading();

const verifyLog = ref('');

watch(
  () => [userStore.isAuthenticated, userStore.userInfo?.id] as const,
  () => {
    verifyLog.value = '';
  }
);

const maskedAccessToken = computed(() =>
  userStore.accessToken ? `${userStore.accessToken.slice(0, 14)}...（仅存内存）` : '未持有'
);

const handleFetchProfile = async () => {
  try {
    await withLoading(
      api.userApi.getCurrentProfile().then((res) => {
        verifyLog.value = `受保护接口成功 · 服务端校验令牌前缀：${res.data.tokenPrefix} · 时间：${res.data.serverTime}`;
      })
    );
  } catch {
    verifyLog.value = '受保护接口请求失败，请确认登录态是否有效';
  }
};

const handleSimulateConcurrent401 = async () => {
  try {
    await withLoading(
      (async () => {
        await api.userApi.mockExpireAccessToken();
        const [profileRes, statsRes] = await Promise.all([
          api.userApi.getCurrentProfile(),
          api.userApi.getProfileStats()
        ]);
        verifyLog.value = `并发 401 单飞刷新成功 · Profile(${profileRes.data.tokenPrefix}) & Stats(${statsRes.data.tokenPrefix}) 均已自动重放`;
      })()
    );
  } catch {
    verifyLog.value = '并发 401 刷新演练失败，请重试或重新登录';
  }
};

const handleLogout = async () => {
  try {
    await withLoading(userStore.logout());
  } finally {
    router.replace('/login');
  }
};
</script>

<template>
  <CommonPageCard title="User Profile Page" max-width="560px">
    <div class="user-info">
      <div class="label">Username:</div>

      <div class="value">
        {{ userStore.userInfo?.username || 'Guest' }}
      </div>
    </div>

    <div class="user-info">
      <div class="label">Access Token:</div>

      <div class="value">
        {{ maskedAccessToken }}
      </div>
    </div>

    <p v-if="verifyLog" class="verify-log">{{ verifyLog }}</p>

    <div class="action-group">
      <button class="action-btn" type="button" :disabled="loading" @click="handleFetchProfile">
        请求受保护接口
      </button>

      <button
        v-if="config.ENABLE_AUTH_MOCK"
        class="action-btn action-btn-secondary"
        type="button"
        :disabled="loading"
        @click="handleSimulateConcurrent401"
      >
        模拟并发 401 单飞无感刷新
      </button>

      <button class="logout-btn" type="button" :disabled="loading" @click="handleLogout">
        Logout
      </button>
    </div>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.user-info {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin-bottom: 16px;
}

.label {
  min-width: 112px;
  font-weight: bold;
}

.value {
  overflow-wrap: anywhere;
}

.verify-log {
  padding: 12px 14px;
  margin: 16px 0 20px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-success-strong);
  background: var(--bg-success-soft);
  border: 1px solid var(--border-success-soft);
  border-radius: 8px;
}

.action-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 24px;
}

.action-btn,
.logout-btn {
  width: 100%;
  min-height: 44px;
  padding: 0 16px;
  font-size: 15px;
  color: #fff;
  cursor: pointer;
  border: none;
  border-radius: 8px;
}

.action-btn {
  background: #409eff;
}

.action-btn-secondary {
  background: #67c23a;
}

.logout-btn {
  background: #f56c6c;
}

.action-btn:hover:not(:disabled),
.logout-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.action-btn:disabled,
.logout-btn:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}
</style>
