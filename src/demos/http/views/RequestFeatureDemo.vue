<script lang="ts" setup>
defineOptions({ name: 'HttpRequestFeatureDemo' });

import { cacheRequest, stableSerialize, HttpError, isHttpError } from '@/api/http';
import { useLocalLoading } from '@/composables';

const { loading, withLoading } = useLocalLoading();
const mountedAt = ref(new Date().toLocaleTimeString());
const noteInput = ref('切走再切回本页签，这段草稿会被 KeepAlive 保留；右键刷新将重置');
const output = ref<string[]>([]);

const addOutput = (line: string) => {
  output.value.unshift(`[${new Date().toLocaleTimeString()}] ${line}`);
};

const handleTestStableKey = () => {
  const k1 = stableSerialize({ b: 2, a: 1, filter: { z: true, a: 'demo' } });
  const k2 = stableSerialize({ filter: { a: 'demo', z: true }, a: 1, b: 2 });
  addOutput(`键乱序序列化一致性：${k1 === k2 ? '一致' : '不一致'} -> ${k1}`);
};

const handleTestLocalLoading = async () => {
  await withLoading(
    new Promise<void>((resolve) => {
      setTimeout(resolve, 600);
    })
  );
  addOutput('useLocalLoading 并发引用计数任务完成（不触发全局全屏遮罩）');
};

const handleTestStructuredError = () => {
  const err = new HttpError('示例业务异常：库存不足', {
    kind: 'business',
    status: 200,
    code: 'BIZ_4001'
  });
  addOutput(
    `isHttpError=${String(isHttpError(err))} | kind=${err.kind} | code=${err.code ?? '-'} | isCanceled=${String(err.isCanceled)}`
  );
};

const handleClearCache = () => {
  cacheRequest.clearAll();
  addOutput('已调用 cacheRequest.clearAll()（仅清理带 http_cache: 前缀的托管缓存）');
};
</script>

<template>
  <CommonPageCard
    title="Axios 高级封装特性示例"
    subtitle="模块路径：src/demos/http/ · 演示确定性指纹、结构化 HttpError、LRU 缓存与局部 Loading"
    max-width="100%"
  >
    <div class="meta-bar">
      <span>组件挂载时间：{{ mountedAt }}</span>
      <span>局部 Loading 状态：{{ loading ? '请求中...' : '空闲' }}</span>
    </div>

    <div class="keepalive-box">
      <label class="field-label" for="http-demo-note">KeepAlive 状态留存验证输入框</label>
      <input id="http-demo-note" v-model="noteInput" class="field-input" type="text" />
    </div>

    <div class="btn-group">
      <button class="btn btn-primary" type="button" @click="handleTestStableKey">
        验证 stableSerialize 稳定指纹
      </button>

      <button
        class="btn btn-success"
        type="button"
        :disabled="loading"
        @click="handleTestLocalLoading"
      >
        {{ loading ? '加载中...' : '验证 useLocalLoading' }}
      </button>

      <button class="btn btn-warning" type="button" @click="handleTestStructuredError">
        验证结构化 HttpError 守卫
      </button>

      <button class="btn btn-outline" type="button" @click="handleClearCache">
        清理全部 HTTP 托管缓存
      </button>
    </div>

    <div class="result-panel">
      <div class="result-title">验证输出</div>
      <p v-if="output.length === 0" class="result-empty">
        点击上方任意按钮运行 HTTP 封装能力验证。
      </p>
      <ul v-else class="result-list">
        <li v-for="(line, idx) in output" :key="idx">{{ line }}</li>
      </ul>
    </div>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.meta-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  padding: 12px 14px;
  margin-bottom: 16px;
  font-size: 13px;
  color: var(--text-regular);
  background: var(--bg-surface-muted);
  border-radius: 8px;
}

.keepalive-box {
  margin-bottom: 18px;
}

.field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.field-input {
  width: 100%;
  min-height: 44px;
  padding: 0 12px;
  font-size: 14px;
  color: var(--text-primary);
  background: var(--bg-input);
  border: 1px solid var(--border-input);
  border-radius: 8px;
}

.btn-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
}

.btn {
  min-height: 44px;
  padding: 0 16px;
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

.btn-warning {
  background: #e6a23c;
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

.result-panel {
  padding: 14px 16px;
  background: #161b26;
  border-radius: 8px;
}

.result-title {
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 600;
  color: #8b96ab;
}

.result-empty {
  margin: 0;
  font-size: 13px;
  color: #a6b2c9;
}

.result-list {
  padding: 0;
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.7;
  color: #e5eaf3;
  list-style: none;
}
</style>
