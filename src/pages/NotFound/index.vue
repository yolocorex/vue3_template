<script lang="ts" setup>
defineOptions({ name: 'NotFoundPage' });

const router = useRouter();

const handleBackHome = () => {
  router.replace('/');
};
</script>

<template>
  <CommonPageCard max-width="480px" centered>
    <p class="status-code">404</p>

    <h1 class="heading">页面未找到</h1>

    <p class="description">你访问的页面不存在或已被移除，请返回首页继续浏览。</p>

    <button class="back-btn" type="button" @click="handleBackHome">返回首页</button>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.status-code {
  @apply text-[var(--global-color)];

  margin: 0 0 12px;
  font-size: clamp(48px, 10vw, 72px);
  font-weight: 700;
  line-height: 1;
}

.heading {
  margin: 0 0 12px;
  font-size: clamp(20px, 3.5vw, 26px);
}

.description {
  margin: 0 0 28px;
  line-height: 1.6;
  color: var(--text-regular);
}

.back-btn {
  width: 100%;
  max-width: 220px;
  min-height: 44px;
  font-size: 16px;
  color: #fff;
  cursor: pointer;
  background: #409eff;
  border: none;
  border-radius: 8px;
}

.back-btn:hover {
  opacity: 0.9;
}
</style>
