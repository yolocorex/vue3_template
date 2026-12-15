<script lang="ts" setup>
defineOptions({ name: 'BigscreenComputeCommandDemo' });

import ChartBox from '../components/ChartBox.vue';
import type { ChartClickPayload } from '../components/ChartBox.vue';
import { useScreenScale } from '../composables/useScreenScale';
import {
  createInitialAlerts,
  createInitialSnapshot,
  createNextAlert,
  formatFullTimestamp,
  stepTelemetrySnapshot
} from '../data/mockTelemetry';
import type { AlertEvent, AlertSeverity, TelemetrySnapshot } from '../data/mockTelemetry';
import type { BigScreenChartOption } from '../utils/echarts';
import { escapeHtml } from '@/utils';

const screenRootRef = ref<HTMLElement | null>(null);
const scaleViewportRef = ref<HTMLElement | null>(null);

const {
  layoutMode,
  scaleRatio,
  isFullscreen,
  isPseudoFullscreen,
  scaledStageStyle,
  setLayoutMode,
  toggleFullscreen
} = useScreenScale({
  designWidth: 1920,
  designHeight: 1080,
  containerRef: scaleViewportRef,
  fullscreenTargetRef: screenRootRef
});

const snapshot = ref<TelemetrySnapshot>(createInitialSnapshot());
const alerts = ref<AlertEvent[]>(createInitialAlerts());
const alertFilter = ref<'all' | AlertSeverity>('all');
const selectedHubId = ref<string>('silicon-valley');
const liveEnabled = ref(true);
const refreshIntervalMs = ref<2000 | 5000>(2000);
const clockText = ref(formatFullTimestamp(new Date()));

let dataTimerId: number | null = null;
let clockTimerId: number | null = null;
let pageActive = true;

const selectedHub = computed(
  () =>
    snapshot.value.hubs.find((hub) => hub.id === selectedHubId.value) ??
    snapshot.value.hubs[0] ??
    null
);

const filteredAlerts = computed(() => {
  if (alertFilter.value === 'all') return alerts.value;
  return alerts.value.filter((item) => item.severity === alertFilter.value);
});

const unackedAlertCount = computed(
  () => alerts.value.filter((item) => !item.acknowledged && item.severity !== 'info').length
);

const regionBarOption = computed<BigScreenChartOption>(() => {
  const sorted = [...snapshot.value.hubs].sort((a, b) => a.loadPercent - b.loadPercent);
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(8, 19, 38, 0.94)',
      borderColor: '#1d4ed8',
      textStyle: { color: '#e2e8f0', fontSize: 12 }
    },
    grid: { top: 8, right: 36, bottom: 8, left: 10, containLabel: true },
    xAxis: {
      type: 'value',
      max: 100,
      splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.1)' } },
      axisLabel: { color: '#7dd3fc', fontSize: 11, formatter: '{value}%' }
    },
    yAxis: {
      type: 'category',
      data: sorted.map((h) => h.name.split(' · ')[0] ?? h.name),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#cbd5e1', fontSize: 11 }
    },
    series: [
      {
        name: '算力负载率',
        type: 'bar',
        barWidth: 10,
        showBackground: true,
        backgroundStyle: { color: 'rgba(30, 58, 138, 0.25)', borderRadius: 6 },
        label: {
          show: true,
          position: 'right',
          color: '#bae6fd',
          fontSize: 11,
          formatter: '{c}%'
        },
        itemStyle: {
          borderRadius: 6,
          color: (params) => {
            const val = Number(params.value ?? 0);
            if (val >= 88) return '#f59e0b';
            if (val >= 75) return '#38bdf8';
            return '#00e5ff';
          }
        },
        data: sorted.map((h) => h.loadPercent)
      }
    ]
  };
});

const resourcePieOption = computed<BigScreenChartOption>(() => ({
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(8, 19, 38, 0.94)',
    borderColor: '#1d4ed8',
    textStyle: { color: '#e2e8f0', fontSize: 12 },
    formatter: '{b}: {c}%'
  },
  legend: {
    bottom: 0,
    icon: 'circle',
    itemWidth: 8,
    itemHeight: 8,
    textStyle: { color: '#94a3b8', fontSize: 11 }
  },
  series: [
    {
      name: '算力配比',
      type: 'pie',
      radius: ['52%', '74%'],
      center: ['50%', '43%'],
      avoidLabelOverlap: true,
      itemStyle: {
        borderColor: '#091529',
        borderWidth: 2,
        borderRadius: 4
      },
      label: { show: false },
      data: snapshot.value.resources.map((item) => ({
        name: item.name,
        value: item.value,
        itemStyle: { color: item.color }
      }))
    }
  ]
}));

const topologyOption = computed<BigScreenChartOption>(() => {
  const hubMap = new Map(snapshot.value.hubs.map((hub) => [hub.id, hub]));

  const routeLines = snapshot.value.routes
    .map((route) => {
      const from = hubMap.get(route.fromId);
      const to = hubMap.get(route.toId);
      if (!from || !to) return null;
      return {
        fromName: from.name,
        toName: to.name,
        coords: [from.coords, to.coords],
        value: route.throughputGbps
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(6, 15, 31, 0.95)',
      borderColor: '#00e5ff',
      textStyle: { color: '#f8fafc', fontSize: 12 },
      formatter: (params) => {
        const record = params as {
          seriesType?: string;
          name?: string;
          data?: {
            pflops?: number;
            loadPercent?: number;
            latencyMs?: number;
            fromName?: string;
            toName?: string;
            value?: number;
          };
        };
        if (record.seriesType === 'effectScatter' && record.data) {
          const safeName = escapeHtml(record.name ?? '');
          const safePflops = escapeHtml(record.data.pflops ?? 0);
          const safeLoad = escapeHtml(record.data.loadPercent ?? 0);
          const safeLatency = escapeHtml(record.data.latencyMs ?? 0);
          return `${safeName}<br/>算力：${safePflops} PFLOPS<br/>负载：${safeLoad}% · 延迟：${safeLatency}ms`;
        }
        if (record.seriesType === 'lines' && record.data?.fromName && record.data?.toName) {
          const safeFrom = escapeHtml(record.data.fromName);
          const safeTo = escapeHtml(record.data.toName);
          const safeThroughput = escapeHtml(record.data.value ?? 0);
          return `${safeFrom} → ${safeTo}<br/>实时吞吐：${safeThroughput} Gbps`;
        }
        return escapeHtml(record.name || '跨区调度链路');
      }
    },
    grid: { top: 24, right: 20, bottom: 26, left: 36 },
    xAxis: {
      type: 'value',
      min: -150,
      max: 165,
      interval: 45,
      axisLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.2)' } },
      splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.08)', type: 'dashed' } },
      axisLabel: {
        color: '#64748b',
        fontSize: 10,
        formatter: (val: number) => (val === 0 ? '0°' : val > 0 ? `${val}°E` : `${Math.abs(val)}°W`)
      }
    },
    yAxis: {
      type: 'value',
      min: -45,
      max: 70,
      interval: 25,
      axisLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.2)' } },
      splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.08)', type: 'dashed' } },
      axisLabel: {
        color: '#64748b',
        fontSize: 10,
        formatter: (val: number) => (val === 0 ? 'EQ' : val > 0 ? `${val}°N` : `${Math.abs(val)}°S`)
      }
    },
    series: [
      {
        name: '跨区调度飞线',
        type: 'lines',
        coordinateSystem: 'cartesian2d',
        zlevel: 1,
        effect: {
          show: true,
          period: 4.2,
          trailLength: 0.34,
          color: '#67e8f9',
          symbol: 'arrow',
          symbolSize: 5
        },
        lineStyle: {
          color: '#0ea5e9',
          width: 1.4,
          opacity: 0.42,
          curveness: 0.2
        },
        data: routeLines
      },
      {
        name: '全球算力枢纽',
        type: 'effectScatter',
        coordinateSystem: 'cartesian2d',
        zlevel: 2,
        rippleEffect: {
          brushType: 'stroke',
          scale: 3.4,
          period: 4
        },
        label: {
          show: true,
          position: 'top',
          distance: 6,
          color: '#e2e8f0',
          fontSize: 11,
          formatter: (params) => {
            const label = String(params.name ?? '');
            return label.split(' · ')[0] ?? label;
          }
        },
        data: snapshot.value.hubs.map((hub) => {
          const isSelected = hub.id === selectedHubId.value;
          const color =
            hub.status === 'degraded' ? '#ef4444' : hub.status === 'busy' ? '#f59e0b' : '#00e5ff';
          return {
            name: hub.name,
            value: [hub.coords[0], hub.coords[1]],
            pflops: hub.pflops,
            loadPercent: hub.loadPercent,
            latencyMs: hub.latencyMs,
            symbolSize: isSelected ? 15 : 10,
            itemStyle: {
              color,
              borderColor: isSelected ? '#ffffff' : color,
              borderWidth: isSelected ? 2 : 0,
              shadowBlur: 12,
              shadowColor: color
            }
          };
        })
      }
    ]
  };
});

const trendOption = computed<BigScreenChartOption>(() => ({
  tooltip: {
    trigger: 'axis',
    backgroundColor: 'rgba(8, 19, 38, 0.94)',
    borderColor: '#1d4ed8',
    textStyle: { color: '#e2e8f0', fontSize: 12 }
  },
  legend: {
    top: 0,
    right: 6,
    itemWidth: 10,
    itemHeight: 6,
    textStyle: { color: '#94a3b8', fontSize: 11 }
  },
  grid: { top: 30, right: 44, bottom: 22, left: 48 },
  xAxis: {
    type: 'category',
    boundaryGap: false,
    data: snapshot.value.trend.map((p) => p.time),
    axisLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.2)' } },
    axisLabel: { color: '#64748b', fontSize: 10 }
  },
  yAxis: [
    {
      type: 'value',
      name: 'Gbps',
      nameTextStyle: { color: '#64748b', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.08)' } },
      axisLabel: { color: '#7dd3fc', fontSize: 10 }
    },
    {
      type: 'value',
      name: 'ms',
      min: 8,
      max: 36,
      nameTextStyle: { color: '#64748b', fontSize: 10 },
      splitLine: { show: false },
      axisLabel: { color: '#fbbf24', fontSize: 10 }
    }
  ],
  series: [
    {
      name: '入站吞吐',
      type: 'line',
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 2, color: '#00e5ff' },
      areaStyle: { color: 'rgba(0, 229, 255, 0.16)' },
      data: snapshot.value.trend.map((p) => p.inboundGbps)
    },
    {
      name: '出站吞吐',
      type: 'line',
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 2, color: '#3b82f6' },
      areaStyle: { color: 'rgba(59, 130, 246, 0.12)' },
      data: snapshot.value.trend.map((p) => p.outboundGbps)
    },
    {
      name: 'P99 延迟',
      type: 'line',
      yAxisIndex: 1,
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 2, type: 'dashed', color: '#f59e0b' },
      data: snapshot.value.trend.map((p) => p.p99LatencyMs)
    }
  ]
}));

const healthRadarOption = computed<BigScreenChartOption>(() => ({
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(8, 19, 38, 0.94)',
    borderColor: '#1d4ed8',
    textStyle: { color: '#e2e8f0', fontSize: 12 }
  },
  legend: {
    bottom: 0,
    itemWidth: 10,
    itemHeight: 6,
    textStyle: { color: '#94a3b8', fontSize: 11 }
  },
  radar: {
    center: ['50%', '46%'],
    radius: '54%',
    axisNameGap: 6,
    splitNumber: 4,
    axisName: { color: '#94a3b8', fontSize: 11 },
    splitLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.18)' } },
    splitArea: { areaStyle: { color: ['rgba(14, 165, 233, 0.04)', 'transparent'] } },
    axisLine: { lineStyle: { color: 'rgba(56, 189, 248, 0.2)' } },
    indicator: [
      { name: '算力饱和', max: 100 },
      { name: '网络可用', max: 100 },
      { name: '能耗效率', max: 100 },
      { name: '容灾冗余', max: 100 },
      { name: '冷启速度', max: 100 }
    ]
  },
  series: [
    {
      type: 'radar',
      data: [
        {
          name: '实时集群评分',
          value: snapshot.value.healthCurrent,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { color: '#00e5ff', width: 2 },
          itemStyle: { color: '#00e5ff' },
          areaStyle: { color: 'rgba(0, 229, 255, 0.22)' }
        },
        {
          name: 'SLA 基准线',
          value: snapshot.value.healthBaseline,
          symbol: 'none',
          lineStyle: { color: '#64748b', width: 1.5, type: 'dashed' },
          areaStyle: { color: 'rgba(100, 116, 139, 0.08)' }
        }
      ]
    }
  ]
}));

const handleTopologyClick = (payload: ChartClickPayload) => {
  const matched = snapshot.value.hubs.find((hub) => hub.name === payload.name);
  if (matched) {
    selectedHubId.value = matched.id;
  }
};

const acknowledgeAlert = (id: string) => {
  alerts.value = alerts.value.map((item) =>
    item.id === id ? { ...item, acknowledged: true } : item
  );
};

const clearTimers = () => {
  if (dataTimerId !== null) {
    window.clearInterval(dataTimerId);
    dataTimerId = null;
  }
  if (clockTimerId !== null) {
    window.clearInterval(clockTimerId);
    clockTimerId = null;
  }
};

const startTimers = () => {
  clearTimers();
  if (!pageActive || document.hidden) return;

  clockText.value = formatFullTimestamp(new Date());
  clockTimerId = window.setInterval(() => {
    clockText.value = formatFullTimestamp(new Date());
  }, 1000);

  if (liveEnabled.value) {
    dataTimerId = window.setInterval(() => {
      snapshot.value = stepTelemetrySnapshot(snapshot.value);
      if (Math.random() > 0.45) {
        alerts.value = [createNextAlert(snapshot.value.hubs), ...alerts.value].slice(0, 12);
      }
    }, refreshIntervalMs.value);
  }
};

const toggleLiveStream = () => {
  liveEnabled.value = !liveEnabled.value;
  startTimers();
};

const setRefreshRate = (ms: 2000 | 5000) => {
  refreshIntervalMs.value = ms;
  startTimers();
};

const handleVisibilityChange = () => {
  if (document.hidden) {
    clearTimers();
  } else {
    startTimers();
  }
};

onMounted(() => {
  pageActive = true;
  startTimers();
  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onActivated(() => {
  pageActive = true;
  startTimers();
});

onDeactivated(() => {
  pageActive = false;
  clearTimers();
});

onBeforeUnmount(() => {
  pageActive = false;
  clearTimers();
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});
</script>

<template>
  <div
    ref="screenRootRef"
    class="bigscreen-shell"
    :class="{
      'is-scale-mode': layoutMode === 'scale',
      'is-pseudo-fullscreen': isPseudoFullscreen,
      'is-fullscreen-active': isFullscreen
    }"
  >
    <div class="command-toolbar" aria-label="大屏模式与控制栏">
      <div class="toolbar-brand">
        <span class="live-dot" :class="{ 'is-paused': !liveEnabled }"></span>
        <span class="brand-code">AETHER GRID</span>
        <span class="brand-sep">·</span>
        <span class="brand-sub">全球算力与边缘节点实时监控大屏</span>
      </div>

      <div class="toolbar-controls">
        <button
          class="ctrl-btn"
          :class="{ 'is-active': liveEnabled }"
          type="button"
          @click="toggleLiveStream"
        >
          {{ liveEnabled ? '实时推送：开' : '实时推送：暂停' }}
        </button>

        <div class="rate-switch" role="group" aria-label="数据刷新频率">
          <button
            class="rate-btn"
            :class="{ 'is-active': refreshIntervalMs === 2000 }"
            type="button"
            @click="setRefreshRate(2000)"
          >
            2s
          </button>
          <button
            class="rate-btn"
            :class="{ 'is-active': refreshIntervalMs === 5000 }"
            type="button"
            @click="setRefreshRate(5000)"
          >
            5s
          </button>
        </div>

        <div class="rate-switch" role="group" aria-label="大屏适配模式">
          <button
            class="rate-btn"
            :class="{ 'is-active': layoutMode === 'responsive' }"
            type="button"
            @click="setLayoutMode('responsive')"
          >
            流式自适应
          </button>
          <button
            class="rate-btn"
            :class="{ 'is-active': layoutMode === 'scale' }"
            type="button"
            @click="setLayoutMode('scale')"
          >
            16:9 等比缩放
          </button>
        </div>

        <button class="ctrl-btn is-accent" type="button" @click="toggleFullscreen">
          {{ isFullscreen ? '退出沉浸全屏' : '沉浸全屏' }}
        </button>
      </div>
    </div>

    <div ref="scaleViewportRef" class="screen-viewport">
      <div class="screen-canvas" :style="scaledStageStyle">
        <header class="screen-header">
          <div class="title-cluster">
            <span class="eyebrow-tag">GLOBAL COMPUTE TELEMETRY · ECHARTS TREE-SHAKEN</span>
            <h1 class="screen-title">AETHER GRID 全球算力态势指挥中心</h1>
          </div>

          <div class="header-meta">
            <span v-if="layoutMode === 'scale'" class="scale-badge">
              1920×1080 · {{ Math.round(scaleRatio * 100) }}%
            </span>
            <span class="clock-readout">{{ clockText }}</span>
          </div>
        </header>

        <section class="kpi-ribbon" aria-label="核心运行指标">
          <article class="kpi-card">
            <span class="kpi-label">全球实时算力负载</span>
            <div class="kpi-value-row">
              <strong class="kpi-num">{{ snapshot.totalPflops.toFixed(1) }}</strong>
              <span class="kpi-unit">PFLOPS</span>
            </div>
            <span class="kpi-delta is-up">
              {{ snapshot.pflopsDeltaPercent >= 0 ? '+' : '' }}{{ snapshot.pflopsDeltaPercent }}%
              较上小时
            </span>
          </article>

          <article class="kpi-card">
            <span class="kpi-label">在线边缘算力节点</span>
            <div class="kpi-value-row">
              <strong class="kpi-num">{{ snapshot.onlineNodes }}</strong>
              <span class="kpi-unit">/ {{ snapshot.totalNodes }}</span>
            </div>
            <span class="kpi-delta is-good">
              可用率 {{ ((snapshot.onlineNodes / snapshot.totalNodes) * 100).toFixed(2) }}%
            </span>
          </article>

          <article class="kpi-card">
            <span class="kpi-label">全网跨区实时吞吐</span>
            <div class="kpi-value-row">
              <strong class="kpi-num">{{ snapshot.globalThroughputGbps.toLocaleString() }}</strong>
              <span class="kpi-unit">Gbps</span>
            </div>
            <span class="kpi-delta is-cyan">8 条骨干飞线活跃调度</span>
          </article>

          <article class="kpi-card">
            <span class="kpi-label">全球 P99 调度延迟</span>
            <div class="kpi-value-row">
              <strong class="kpi-num">{{ snapshot.p99LatencyMs.toFixed(1) }}</strong>
              <span class="kpi-unit">ms</span>
            </div>
            <span class="kpi-delta" :class="snapshot.p99LatencyMs <= 22 ? 'is-good' : 'is-warn'">
              {{ snapshot.p99LatencyMs <= 22 ? 'SLA 达标 (< 25ms)' : '局部链路波动' }}
            </span>
          </article>
        </section>

        <section class="command-grid" aria-label="大屏核心可视化面板">
          <div class="grid-column">
            <article class="panel-box">
              <div class="panel-head">
                <h2 class="panel-title">区域算力负载均衡</h2>
                <span class="panel-tag">TOP 8 HUBS</span>
              </div>
              <div class="panel-body">
                <ChartBox :option="regionBarOption" min-height="175px" :stagger-frames="1" />
              </div>
            </article>

            <article class="panel-box">
              <div class="panel-head">
                <h2 class="panel-title">集群算力资源配比</h2>
                <span class="panel-tag">WORKLOAD MIX</span>
              </div>
              <div class="panel-body">
                <ChartBox :option="resourcePieOption" min-height="165px" :stagger-frames="3" />
              </div>
            </article>
          </div>

          <div class="grid-column is-center">
            <article class="panel-box is-hero">
              <div class="panel-head">
                <h2 class="panel-title">全球边缘节点拓扑与实时调度飞线</h2>
                <span class="panel-tag">点击枢纽查看详情</span>
              </div>

              <div class="panel-body topology-body">
                <ChartBox
                  :option="topologyOption"
                  min-height="205px"
                  :stagger-frames="0"
                  @chart-click="handleTopologyClick"
                />

                <div v-if="selectedHub" class="hub-inspector" aria-label="选中枢纽详情">
                  <div class="inspector-top">
                    <span class="inspector-name">{{ selectedHub.name }}</span>
                    <span class="inspector-region">{{ selectedHub.region }}</span>
                  </div>
                  <div class="inspector-metrics">
                    <span>
                      算力 <strong>{{ selectedHub.pflops }} PF</strong>
                    </span>
                    <span>
                      负载 <strong>{{ selectedHub.loadPercent }}%</strong>
                    </span>
                    <span>
                      带宽 <strong>{{ selectedHub.bandwidthGbps }} Gbps</strong>
                    </span>
                    <span>
                      RTT <strong>{{ selectedHub.latencyMs }} ms</strong>
                    </span>
                  </div>
                </div>
              </div>
            </article>

            <article class="panel-box">
              <div class="panel-head">
                <h2 class="panel-title">全网吞吐与 P99 延迟双轴趋势</h2>
                <span class="panel-tag">REALTIME SERIES</span>
              </div>
              <div class="panel-body">
                <ChartBox :option="trendOption" min-height="160px" :stagger-frames="2" />
              </div>
            </article>
          </div>

          <div class="grid-column">
            <article class="panel-box">
              <div class="panel-head">
                <h2 class="panel-title">集群多维健康度评估</h2>
                <span class="panel-tag">SLA RADAR</span>
              </div>
              <div class="panel-body">
                <ChartBox :option="healthRadarOption" min-height="170px" :stagger-frames="4" />
              </div>
            </article>

            <article class="panel-box is-alerts">
              <div class="panel-head">
                <h2 class="panel-title">
                  实时告警事件流
                  <span v-if="unackedAlertCount > 0" class="alert-badge">
                    {{ unackedAlertCount }} 未确认
                  </span>
                </h2>

                <div class="alert-filters">
                  <button
                    class="mini-filter"
                    :class="{ 'is-active': alertFilter === 'all' }"
                    type="button"
                    @click="alertFilter = 'all'"
                  >
                    全部
                  </button>
                  <button
                    class="mini-filter"
                    :class="{ 'is-active': alertFilter === 'warn' }"
                    type="button"
                    @click="alertFilter = 'warn'"
                  >
                    告警
                  </button>
                  <button
                    class="mini-filter"
                    :class="{ 'is-active': alertFilter === 'critical' }"
                    type="button"
                    @click="alertFilter = 'critical'"
                  >
                    异常
                  </button>
                </div>
              </div>

              <ul class="alert-list">
                <li
                  v-for="item in filteredAlerts"
                  :key="item.id"
                  class="alert-row"
                  :class="[`is-${item.severity}`, { 'is-acked': item.acknowledged }]"
                >
                  <div class="alert-meta">
                    <span class="alert-hub">{{ item.hubName }}</span>
                    <span class="alert-time">{{ item.timestamp }}</span>
                  </div>
                  <p class="alert-msg">{{ item.message }}</p>
                  <div class="alert-foot">
                    <span class="severity-chip">{{ item.severity.toUpperCase() }}</span>
                    <button
                      v-if="!item.acknowledged"
                      class="ack-btn"
                      type="button"
                      @click="acknowledgeAlert(item.id)"
                    >
                      确认处理
                    </button>
                    <span v-else class="acked-label">已确认</span>
                  </div>
                </li>
              </ul>
            </article>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.bigscreen-shell {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  color: #e2e8f0;
}

.bigscreen-shell.is-fullscreen-active {
  height: 100vh;
  height: 100dvh;
  padding: 10px;
  background: #030812;
}

.bigscreen-shell.is-pseudo-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 2000;
  overflow: auto;
}

.command-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  background: #081326;
  border: 1px solid #16325b;
  border-radius: 10px;
}

.toolbar-brand {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 13px;
}

.live-dot {
  width: 8px;
  height: 8px;
  background: #10b981;
  border-radius: 50%;
  box-shadow: 0 0 8px #10b981;
}

.live-dot.is-paused {
  background: #64748b;
  box-shadow: none;
}

.brand-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-weight: 700;
  color: #00e5ff;
  letter-spacing: 0.08em;
}

.brand-sep {
  color: #475569;
}

.brand-sub {
  color: #cbd5e1;
}

.toolbar-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.ctrl-btn {
  min-height: 32px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: #cbd5e1;
  cursor: pointer;
  background: #0f2140;
  border: 1px solid #1e3a68;
  border-radius: 7px;
  transition:
    border-color 0.15s ease,
    color 0.15s ease,
    background-color 0.15s ease;

  @media (width <= 767px) {
    min-height: 44px;
    padding: 0 12px;
  }
}

.ctrl-btn:hover {
  color: #f8fafc;
  border-color: #00e5ff;
}

.ctrl-btn.is-active {
  color: #10b981;
  border-color: rgb(16 185 129 / 45%);
}

.ctrl-btn.is-accent {
  color: #041322;
  background: #00e5ff;
  border-color: #00e5ff;
}

.ctrl-btn.is-accent:hover {
  color: #041322;
  background: #67e8f9;
}

.rate-switch {
  display: inline-flex;
  overflow: hidden;
  background: #0b1830;
  border: 1px solid #1e3a68;
  border-radius: 8px;
}

.rate-btn {
  min-height: 30px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  color: #94a3b8;
  cursor: pointer;
  background: transparent;
  border: none;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;

  @media (width <= 767px) {
    min-height: 44px;
    padding: 0 12px;
  }
}

.rate-btn.is-active {
  color: #041322;
  background: #38bdf8;
}

.screen-viewport {
  width: 100%;
}

.bigscreen-shell.is-scale-mode .screen-viewport {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #030812;
  border: 1px solid #16325b;
  border-radius: 14px;
}

.bigscreen-shell.is-scale-mode.is-fullscreen-active .screen-viewport {
  flex: 1;
  min-height: 0;
  aspect-ratio: auto;
}

.screen-canvas {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  background:
    radial-gradient(circle at 50% 0%, rgb(14 165 233 / 15%), transparent 52%),
    linear-gradient(180deg, #040b18 0%, #071225 100%);
  border: 1px solid #16325b;
  border-radius: 12px;

  @media (width >= 1200px) {
    min-height: calc(100dvh - 166px);
  }

  @media (width <= 767px) {
    padding: 10px;
  }
}

.bigscreen-shell.is-scale-mode .screen-canvas {
  flex-shrink: 0;
  min-height: 0;
  border-radius: 0;
  transform-origin: center center;
}

.screen-header {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 6px;
  border-bottom: 1px solid rgb(56 189 248 / 20%);
}

.title-cluster {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  align-items: baseline;
}

.eyebrow-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 600;
  color: #38bdf8;
  letter-spacing: 0.1em;
}

.screen-title {
  margin: 0;
  font-size: clamp(16px, 1.8vw, 20px);
  font-weight: 700;
  color: #f8fafc;
  letter-spacing: 0.04em;
}

.header-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.scale-badge {
  padding: 4px 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  color: #67e8f9;
  background: rgb(0 229 255 / 12%);
  border: 1px solid rgb(0 229 255 / 32%);
  border-radius: 999px;
}

.clock-readout {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #bae6fd;
}

.kpi-ribbon {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;

  @media (width <= 1199px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (width <= 639px) {
    grid-template-columns: 1fr;
  }
}

.bigscreen-shell.is-scale-mode .kpi-ribbon {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.kpi-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 12px;
  background: linear-gradient(160deg, rgb(12 26 51 / 92%) 0%, rgb(8 19 38 / 92%) 100%);
  border: 1px solid #16325b;
  border-radius: 8px;
}

.kpi-label {
  font-size: 11px;
  color: #94a3b8;
}

.kpi-value-row {
  display: flex;
  gap: 6px;
  align-items: baseline;
}

.kpi-num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: clamp(20px, 1.9vw, 25px);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
  color: #f8fafc;
}

.kpi-unit {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  color: #64748b;
}

.kpi-delta {
  font-size: 12px;
  font-weight: 500;
}

.kpi-delta.is-up,
.kpi-delta.is-good {
  color: #34d399;
}

.kpi-delta.is-cyan {
  color: #38bdf8;
}

.kpi-delta.is-warn {
  color: #fbbf24;
}

.command-grid {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 3fr) minmax(0, 5.4fr) minmax(0, 3.2fr);
  gap: 8px;
  min-height: 0;

  @media (width <= 1199px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (width <= 767px) {
    grid-template-columns: 1fr;
  }
}

.bigscreen-shell.is-scale-mode .command-grid {
  grid-template-columns: minmax(0, 3fr) minmax(0, 5.4fr) minmax(0, 3.2fr);
}

.grid-column {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  min-height: 0;
}

.grid-column.is-center {
  @media (width <= 1199px) {
    grid-column: 1 / -1;
    order: -1;
  }
}

.bigscreen-shell.is-scale-mode .grid-column.is-center {
  grid-column: auto;
  order: 0;
}

.panel-box {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 10px 12px;
  background: rgb(9 21 41 / 88%);
  border: 1px solid #16325b;
  border-radius: 9px;
}

.panel-box.is-hero {
  flex: 1.35;
}

.panel-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.panel-title {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: #f1f5f9;
}

.panel-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  color: #38bdf8;
  letter-spacing: 0.08em;
}

.panel-body {
  position: relative;
  flex: 1;
  min-height: 0;
}

.topology-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hub-inspector {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  background: rgb(6 17 34 / 92%);
  border: 1px solid rgb(0 229 255 / 32%);
  border-radius: 8px;
}

.inspector-top {
  display: flex;
  gap: 8px;
  align-items: center;
}

.inspector-name {
  font-size: 13px;
  font-weight: 600;
  color: #00e5ff;
}

.inspector-region {
  padding: 2px 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  color: #94a3b8;
  background: rgb(148 163 184 / 12%);
  border-radius: 4px;
}

.inspector-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 12px;
  color: #94a3b8;
}

.inspector-metrics strong {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  color: #f8fafc;
}

.alert-badge {
  padding: 2px 7px;
  font-size: 11px;
  font-weight: 600;
  color: #fef3c7;
  background: rgb(245 158 11 / 25%);
  border: 1px solid rgb(245 158 11 / 50%);
  border-radius: 999px;
}

.alert-filters {
  display: inline-flex;
  gap: 4px;
}

.mini-filter {
  min-height: 28px;
  padding: 0 8px;
  font-size: 11px;
  color: #94a3b8;
  cursor: pointer;
  background: #0d1f3c;
  border: 1px solid #1e3a68;
  border-radius: 6px;

  @media (width <= 767px) {
    min-height: 44px;
    padding: 0 12px;
  }
}

.mini-filter.is-active {
  color: #041322;
  background: #00e5ff;
  border-color: #00e5ff;
}

.alert-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  max-height: 195px;
  padding: 0;
  margin: 0;
  overflow-y: auto;
  list-style: none;
}

.alert-row {
  padding: 7px 9px;
  background: rgb(12 26 51 / 78%);
  border-left: 3px solid #38bdf8;
  border-radius: 6px;
}

.alert-row.is-warn {
  border-left-color: #f59e0b;
}

.alert-row.is-critical {
  border-left-color: #ef4444;
}

.alert-row.is-acked {
  opacity: 0.62;
}

.alert-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  font-size: 11px;
}

.alert-hub {
  font-weight: 600;
  color: #e2e8f0;
}

.alert-time {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  color: #64748b;
}

.alert-msg {
  margin: 0 0 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #cbd5e1;
}

.alert-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.severity-chip {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 600;
  color: #94a3b8;
}

.ack-btn {
  min-height: 28px;
  padding: 0 9px;
  font-size: 11px;
  font-weight: 500;
  color: #00e5ff;
  cursor: pointer;
  background: rgb(0 229 255 / 12%);
  border: 1px solid rgb(0 229 255 / 35%);
  border-radius: 6px;

  @media (width <= 767px) {
    min-height: 44px;
    padding: 0 14px;
  }
}

.ack-btn:hover {
  color: #041322;
  background: #00e5ff;
}

.acked-label {
  font-size: 11px;
  color: #64748b;
}
</style>
