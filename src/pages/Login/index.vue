<script lang="ts" setup>
defineOptions({ name: 'LoginPage' });

import { useUserStore } from '@/store/user';
import { useLocalLoading } from '@/composables';
import { isSafeRedirect } from '@/utils';

const router = useRouter();
const route = useRoute();
const userStore = useUserStore();
const { loading, withLoading } = useLocalLoading();

const username = ref('jack');
const password = ref('demo123456');

const handleLogin = async () => {
  if (loading.value) return;
  const trimmedUsername = username.value.trim();
  if (!trimmedUsername || !password.value) return;

  try {
    await withLoading(
      userStore.login({
        username: trimmedUsername,
        password: password.value
      })
    );
  } catch {
    // 错误已由全局 HTTP 拦截器提示，阻止未捕获异常与错误跳转
    return;
  }

  const redirect = route.query.redirect;
  router.replace(isSafeRedirect(redirect) ? redirect : '/profile');
};
</script>

<template>
  <CommonPageCard
    title="Login Page"
    subtitle="短效 Access Token 仅存内存 · 长效 Refresh Token 托管于 HttpOnly Cookie"
    max-width="420px"
    centered
  >
    <form @submit.prevent="handleLogin">
      <div class="form-field">
        <label class="field-label" for="login-username">Username</label>

        <input
          id="login-username"
          v-model="username"
          class="field-input"
          type="text"
          autocomplete="username"
          required
        />
      </div>

      <div class="form-field">
        <label class="field-label" for="login-password">Password</label>

        <input
          id="login-password"
          v-model="password"
          class="field-input"
          type="password"
          autocomplete="current-password"
          required
        />
      </div>

      <button class="login-btn" type="submit" :disabled="loading">
        {{ loading ? 'Logging in...' : 'Login' }}
      </button>

      <div class="footer-links">
        <router-link class="back-link" to="/">返回首页</router-link>
      </div>
    </form>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.form-field {
  margin-bottom: 16px;
  text-align: left;
}

.field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.field-input {
  width: 100%;
  min-height: 44px;
  padding: 0 12px;
  font-size: 15px;
  color: var(--text-primary);
  background: var(--bg-input);
  border: 1px solid var(--border-input);
  border-radius: 8px;
}

.field-input:focus {
  outline: none;
  border-color: var(--brand-primary);
}

.login-btn {
  width: 100%;
  min-height: 44px;
  margin-top: 8px;
  font-size: 16px;
  color: #fff;
  cursor: pointer;
  background: #409eff;
  border: none;
  border-radius: 8px;
}

.login-btn:hover:not(:disabled) {
  opacity: 0.9;
}

.login-btn:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.footer-links {
  margin-top: 16px;
}

.back-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 14px;
  color: var(--text-regular);
  text-decoration: none;
}

.back-link:hover {
  color: var(--brand-primary);
}
</style>
