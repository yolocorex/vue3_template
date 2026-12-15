<script lang="ts" setup>
defineOptions({ name: 'WebSocketRealtimeDemo' });

import { RetryStrategy, SubscriptionManager } from '@/api/websocket';
import { useWebSocketStore } from '@/store/websocket';
import { config } from '@/config';

const wsStore = useWebSocketStore();
const logs = ref<string[]>([]);

const addLog = (text: string) => {
  logs.value.unshift(`[${new Date().toLocaleTimeString()}] ${text}`);
};

const handleSimulateBackoff = () => {
  const retry = new RetryStrategy({ baseDelay: 1000, maxDelay: 16000, maxAttempt: 5 });
  const delays: number[] = [];
  let next = retry.nextDelay();
  while (next >= 0) {
    delays.push(next);
    next = retry.nextDelay();
  }
  addLog(`Jitter 指数退避序列(ms)：${delays.join(' -> ')}（达到上限后停止）`);
};

const handleSimulatePubSubIsolation = () => {
  const errors: string[] = [];
  const subs = new SubscriptionManager((_err, ctx) => {
    errors.push(ctx);
  });

  let healthyReceived = '';
  subs.add('chat:demo', () => {
    throw new Error('模拟故障订阅者异常');
  });
  subs.add<string>('chat:demo', (payload) => {
    healthyReceived = payload;
  });

  subs.dispatch({ action: 'CHAT', channel: 'chat:demo', payload: '健康订阅者仍正常收到消息' });
  addLog(`异常隔离验证：捕获故障 ${errors.length} 次 · 健康回调结果="${healthyReceived}"`);
};
</script>

<template>
  <CommonPageCard
    title="WebSocket 五层封装示例"
    subtitle="模块路径：src/demos/websocket/ · 展示状态机、Jitter 指数退避与频道回调异常隔离"
    max-width="100%"
  >
    <div class="info-grid">
      <div class="info-item">
        <span class="label">当前 WS 地址</span>
        <span class="val">{{ config.WEBSOCKET_URL }}</span>
      </div>

      <div class="info-item">
        <span class="label">当前状态机</span>
        <span class="val">{{ wsStore.connectionState }}</span>
      </div>

      <div class="info-item">
        <span class="label">连接可用性</span>
        <span class="val">{{ wsStore.connected ? '已连接' : '未连接' }}</span>
      </div>
    </div>

    <div class="btn-row">
      <button class="btn btn-primary" type="button" @click="handleSimulateBackoff">
        演练 ±20% Jitter 指数退避
      </button>

      <button class="btn btn-success" type="button" @click="handleSimulatePubSubIsolation">
        演练订阅回调异常隔离
      </button>
    </div>

    <div class="log-box">
      <div class="log-title">演练日志</div>
      <p v-if="logs.length === 0" class="log-empty">
        点击上方按钮可离线验证重连退避算法与频道订阅异常隔离机制；接入真实 WS 服务端后可调用
        useWebSocketStore().connect(uid, token)。
      </p>
      <ul v-else class="log-list">
        <li v-for="(item, idx) in logs" :key="idx">{{ item }}</li>
      </ul>
    </div>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 18px;

  @media (width <= 767px) {
    grid-template-columns: 1fr;
  }
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 14px;
  background: var(--bg-surface-muted);
  border-radius: 8px;
}

.label {
  font-size: 12px;
  color: var(--text-secondary);
}

.val {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  overflow-wrap: anywhere;
}

.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 18px;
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

.log-box {
  padding: 14px 16px;
  background: #161b26;
  border-radius: 8px;
}

.log-title {
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 600;
  color: #8b96ab;
}

.log-empty {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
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
