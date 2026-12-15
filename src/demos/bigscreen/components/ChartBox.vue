<script lang="ts" setup>
defineOptions({ name: 'BigscreenChartBox' });

import type { ECharts } from 'echarts/core';
import type { BigScreenChartOption } from '../utils/echarts';

interface EchartsModule {
  echarts: {
    init: (
      dom: HTMLElement,
      theme?: string | object,
      opts?: { renderer?: 'canvas' | 'svg' }
    ) => ECharts;
  };
}

let echartsModulePromise: Promise<EchartsModule> | null = null;

const loadEchartsModule = (): Promise<EchartsModule> => {
  if (!echartsModulePromise) {
    echartsModulePromise = import('../utils/echarts').catch((error) => {
      echartsModulePromise = null;
      throw error;
    });
  }
  return echartsModulePromise;
};

export interface ChartClickPayload {
  name: string;
  seriesName?: string;
  dataIndex: number;
}

export interface ChartBoxProps {
  option: BigScreenChartOption;
  minHeight?: string;
  /** 可选错峰初始化帧数，避免多图表同帧同步初始化阻塞首屏交互 */
  staggerFrames?: number;
}

const props = withDefaults(defineProps<ChartBoxProps>(), {
  minHeight: '210px',
  staggerFrames: 0
});

const emit = defineEmits<{
  chartClick: [payload: ChartClickPayload];
}>();

const hostRef = ref<HTMLElement | null>(null);
const chartInstance = shallowRef<ECharts | null>(null);
const chartReady = ref(false);
const loadError = ref(false);

let resizeObserver: ResizeObserver | null = null;
let resizeRafId: number | null = null;
let initRafId: number | null = null;
let cancelPendingWait: (() => void) | null = null;
let isUnmounted = false;
let isActive = true;
let isInitializing = false;
let pendingOptionUpdate = false;

const canRenderHost = (): boolean => {
  const el = hostRef.value;
  return Boolean(
    el &&
    isActive &&
    !isUnmounted &&
    !document.hidden &&
    el.isConnected &&
    el.clientWidth > 0 &&
    el.clientHeight > 0
  );
};

const getLiveChart = (): ECharts | null => {
  const chart = chartInstance.value;
  if (!chart || chart.isDisposed()) return null;
  return chart;
};

const pauseAnimation = () => {
  getLiveChart()?.getZr()?.animation?.pause();
};

const resumeAnimation = () => {
  if (!canRenderHost()) return;
  getLiveChart()?.getZr()?.animation?.resume();
};

const scheduleResize = () => {
  if (!canRenderHost()) return;
  if (resizeRafId !== null) {
    window.cancelAnimationFrame(resizeRafId);
  }
  resizeRafId = window.requestAnimationFrame(() => {
    resizeRafId = null;
    if (!canRenderHost()) return;
    getLiveChart()?.resize();
  });
};

const cancelWaitFrames = () => {
  if (initRafId !== null) {
    window.cancelAnimationFrame(initRafId);
    initRafId = null;
  }
  if (cancelPendingWait) {
    const cancel = cancelPendingWait;
    cancelPendingWait = null;
    cancel();
  }
};

const waitFrames = (frames: number): Promise<void> =>
  new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (cancelPendingWait === finish) {
        cancelPendingWait = null;
      }
      resolve();
    };
    cancelPendingWait = finish;

    const step = (remaining: number) => {
      if (settled || isUnmounted || !isActive) {
        finish();
        return;
      }
      if (remaining <= 0) {
        finish();
        return;
      }
      initRafId = window.requestAnimationFrame(() => {
        initRafId = null;
        step(remaining - 1);
      });
    };
    step(Math.max(0, frames));
  });

const initChart = async () => {
  if (!hostRef.value || chartInstance.value || isInitializing) return;
  isInitializing = true;
  loadError.value = false;

  try {
    // 先让出首帧完成大屏外壳绘制，并按 staggerFrames 错峰挂载各图表
    await waitFrames(1 + props.staggerFrames);
    if (!canRenderHost()) return;

    const { echarts } = await loadEchartsModule();
    if (!canRenderHost() || !hostRef.value || chartInstance.value) return;

    const instance = echarts.init(hostRef.value, undefined, { renderer: 'canvas' });
    chartInstance.value = instance;
    instance.setOption(props.option);
    pendingOptionUpdate = false;
    chartReady.value = true;

    instance.on('click', (params) => {
      if (typeof params.name === 'string') {
        emit('chartClick', {
          name: params.name,
          seriesName: params.seriesName,
          dataIndex: params.dataIndex
        });
      }
    });
  } catch {
    if (!isUnmounted) {
      loadError.value = true;
    }
  } finally {
    isInitializing = false;
  }
};

const handleVisibilityChange = () => {
  if (document.hidden) {
    pauseAnimation();
  } else if (isActive) {
    if (!getLiveChart()) {
      void initChart();
      return;
    }
    resumeAnimation();
    scheduleResize();
  }
};

watch(
  () => props.option,
  (nextOption) => {
    const chart = getLiveChart();
    if (!chart) return;
    if (!canRenderHost()) {
      pendingOptionUpdate = true;
      return;
    }
    chart.setOption(nextOption, { notMerge: false, lazyUpdate: true });
  },
  { deep: false }
);

onMounted(() => {
  isUnmounted = false;
  isActive = true;
  document.addEventListener('visibilitychange', handleVisibilityChange);

  if (typeof ResizeObserver !== 'undefined' && hostRef.value) {
    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || entry.contentRect.width <= 0 || entry.contentRect.height <= 0) {
        return;
      }
      if (!getLiveChart()) {
        void initChart();
        return;
      }
      scheduleResize();
    });
    resizeObserver.observe(hostRef.value);
  }

  void initChart();
});

onActivated(() => {
  isActive = true;
  const chart = getLiveChart();
  if (!chart) {
    void initChart();
    return;
  }
  resumeAnimation();
  if (pendingOptionUpdate) {
    pendingOptionUpdate = false;
    chart.setOption(props.option, { notMerge: false, lazyUpdate: true });
  }
  scheduleResize();
});

onDeactivated(() => {
  isActive = false;
  cancelWaitFrames();
  if (resizeRafId !== null) {
    window.cancelAnimationFrame(resizeRafId);
    resizeRafId = null;
  }
  pauseAnimation();
});

onBeforeUnmount(() => {
  isUnmounted = true;
  isActive = false;
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  cancelWaitFrames();
  if (resizeRafId !== null) {
    window.cancelAnimationFrame(resizeRafId);
    resizeRafId = null;
  }
  resizeObserver?.disconnect();
  resizeObserver = null;
  const chart = getLiveChart();
  chart?.dispose();
  chartInstance.value = null;
});
</script>

<template>
  <div class="chart-box-wrap" :style="{ minHeight }">
    <div ref="hostRef" class="chart-box" :style="{ minHeight }"></div>

    <div v-if="loadError" class="chart-error" role="alert">
      <span class="chart-error-text">图表引擎加载失败</span>
      <button class="chart-retry-btn" type="button" @click="initChart">重试</button>
    </div>

    <div v-else-if="!chartReady" class="chart-skeleton" aria-hidden="true">
      <span class="skeleton-bar is-lg"></span>
      <span class="skeleton-bar is-md"></span>
      <span class="skeleton-bar is-sm"></span>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.chart-box-wrap {
  position: relative;
  width: 100%;
  height: 100%;
}

.chart-box {
  width: 100%;
  height: 100%;
}

.chart-error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
  background: rgb(8 19 38 / 72%);
  border-radius: 8px;
}

.chart-error-text {
  font-size: 12px;
  color: #fca5a5;
}

.chart-retry-btn {
  min-height: 32px;
  padding: 0 12px;
  font-size: 12px;
  color: #041322;
  cursor: pointer;
  background: #38bdf8;
  border: none;
  border-radius: 6px;
}

.chart-skeleton {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: center;
  padding: 16px;
  pointer-events: none;
  background: rgb(8 19 38 / 55%);
  border-radius: 8px;
}

.skeleton-bar {
  height: 10px;
  background: linear-gradient(
    90deg,
    rgb(30 58 138 / 28%) 0%,
    rgb(56 189 248 / 30%) 50%,
    rgb(30 58 138 / 28%) 100%
  );
  background-size: 200% 100%;
  border-radius: 6px;
  animation: chart-shimmer 1.2s ease-in-out infinite;
}

.skeleton-bar.is-lg {
  width: 82%;
}

.skeleton-bar.is-md {
  width: 64%;
}

.skeleton-bar.is-sm {
  width: 46%;
}

@keyframes chart-shimmer {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}
</style>
