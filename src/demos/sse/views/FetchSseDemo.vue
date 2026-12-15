<script lang="ts" setup>
defineOptions({ name: 'SseFetchStreamDemo' });

import { useSSE } from '@/composables';

interface DemoChunkPayload {
  index: number;
  text: string;
}

const prompt = ref('请用三句话介绍本项目的企业级架构亮点');
const streamedText = ref('');
const eventLogs = ref<string[]>([]);

const { state, isStreaming, lastEventId, start, stop } = useSSE<
  DemoChunkPayload,
  { prompt: string }
>();

const handleStartStream = () => {
  streamedText.value = '';
  eventLogs.value = [];

  start({
    url: '/sse/demo',
    method: 'POST',
    body: { prompt: prompt.value },
    parseJson: true,
    autoReconnect: false,
    onOpen: () => {
      eventLogs.value.push('连接已建立（HTTP 200 text/event-stream）');
    },
    onMessage: (event) => {
      streamedText.value += event.data.text;
      eventLogs.value.push(`收到事件 [${event.event}] id=${event.id ?? '-'} -> ${event.data.text}`);
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : '流式请求失败';
      eventLogs.value.push(`异常：${message}`);
    },
    onClose: () => {
      eventLogs.value.push('流生命周期已结束');
    }
  });
};
</script>

<template>
  <CommonPageCard
    title="Fetch SSE 流式推流示例"
    subtitle="模块路径：src/demos/sse/ · 演示 useSSE 响应式状态机、POST JSON 传参与组件销毁自动中止"
    max-width="100%"
  >
    <div class="status-bar">
      <span
        >当前状态机：<strong>{{ state }}</strong></span
      >
      <span
        >最近 Last-Event-ID：<strong>{{ lastEventId || '暂无' }}</strong></span
      >
    </div>

    <div class="prompt-field">
      <label class="field-label" for="sse-prompt">流式请求 Prompt（POST JSON Body）</label>
      <input id="sse-prompt" v-model="prompt" class="field-input" type="text" />
    </div>

    <div class="btn-row">
      <button
        class="btn btn-primary"
        type="button"
        :disabled="isStreaming"
        @click="handleStartStream"
      >
        {{ isStreaming ? '推流接收中...' : '发起 POST SSE 流式请求' }}
      </button>

      <button class="btn btn-danger" type="button" :disabled="!isStreaming" @click="stop">
        中止流连接
      </button>
    </div>

    <div class="stream-output">
      <div class="panel-title">实时流式输出区</div>
      <p class="stream-text">
        {{ streamedText || '点击「发起 POST SSE 流式请求」查看流式打字机效果...' }}
      </p>
    </div>

    <div v-if="eventLogs.length > 0" class="event-log">
      <div class="panel-title">帧级解析日志</div>
      <ul>
        <li v-for="(item, idx) in eventLogs" :key="idx">{{ item }}</li>
      </ul>
    </div>
  </CommonPageCard>
</template>

<style lang="scss" scoped>
.status-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  padding: 12px 14px;
  margin-bottom: 16px;
  font-size: 13px;
  color: var(--text-regular);
  background: var(--bg-surface-muted);
  border-radius: 8px;
}

.prompt-field {
  margin-bottom: 16px;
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

.btn-danger {
  background: #f56c6c;
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.stream-output {
  padding: 16px;
  margin-bottom: 14px;
  background: var(--bg-success-soft);
  border: 1px solid var(--border-success-soft);
  border-radius: 8px;
}

.panel-title {
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-regular);
}

.stream-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-success-strong);
  white-space: pre-wrap;
}

.event-log {
  padding: 14px 16px;
  background: #161b26;
  border-radius: 8px;
}

.event-log .panel-title {
  color: #8b96ab;
}

.event-log ul {
  padding: 0;
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.7;
  color: #e5eaf3;
  list-style: none;
}
</style>
