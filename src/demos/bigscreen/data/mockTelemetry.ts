export type AlertSeverity = 'info' | 'warn' | 'critical';

export interface ComputeHub {
  id: string;
  name: string;
  region: string;
  coords: [number, number];
  loadPercent: number;
  pflops: number;
  latencyMs: number;
  bandwidthGbps: number;
  status: 'healthy' | 'busy' | 'degraded';
}

export interface DispatchRoute {
  fromId: string;
  toId: string;
  throughputGbps: number;
}

export interface ResourceSlice {
  name: string;
  value: number;
  color: string;
}

export interface ThroughputPoint {
  time: string;
  inboundGbps: number;
  outboundGbps: number;
  p99LatencyMs: number;
}

export interface AlertEvent {
  id: string;
  timestamp: string;
  hubName: string;
  severity: AlertSeverity;
  message: string;
  acknowledged: boolean;
}

export interface TelemetrySnapshot {
  totalPflops: number;
  pflopsDeltaPercent: number;
  onlineNodes: number;
  totalNodes: number;
  globalThroughputGbps: number;
  p99LatencyMs: number;
  hubs: ComputeHub[];
  routes: DispatchRoute[];
  resources: ResourceSlice[];
  trend: ThroughputPoint[];
  healthCurrent: number[];
  healthBaseline: number[];
}

export const INITIAL_HUBS: readonly ComputeHub[] = [
  {
    id: 'shanghai',
    name: '上海 · 华东核心',
    region: 'AP-East',
    coords: [121.5, 31.2],
    loadPercent: 84,
    pflops: 342.6,
    latencyMs: 14.2,
    bandwidthGbps: 1280,
    status: 'busy'
  },
  {
    id: 'tokyo',
    name: '东京 · 亚太枢纽',
    region: 'AP-Northeast',
    coords: [139.7, 35.7],
    loadPercent: 72,
    pflops: 268.4,
    latencyMs: 18.6,
    bandwidthGbps: 980,
    status: 'healthy'
  },
  {
    id: 'singapore',
    name: '新加坡 · 东南边缘',
    region: 'AP-Southeast',
    coords: [103.8, 1.3],
    loadPercent: 67,
    pflops: 214.0,
    latencyMs: 21.4,
    bandwidthGbps: 845,
    status: 'healthy'
  },
  {
    id: 'frankfurt',
    name: '法兰克福 · 欧陆中心',
    region: 'EU-Central',
    coords: [8.6, 50.1],
    loadPercent: 78,
    pflops: 295.2,
    latencyMs: 16.9,
    bandwidthGbps: 1120,
    status: 'healthy'
  },
  {
    id: 'london',
    name: '伦敦 · 金融低延节点',
    region: 'EU-West',
    coords: [-0.1, 51.5],
    loadPercent: 63,
    pflops: 188.5,
    latencyMs: 15.1,
    bandwidthGbps: 790,
    status: 'healthy'
  },
  {
    id: 'silicon-valley',
    name: '硅谷 · 美西算力池',
    region: 'US-West',
    coords: [-122.4, 37.8],
    loadPercent: 89,
    pflops: 386.8,
    latencyMs: 12.8,
    bandwidthGbps: 1460,
    status: 'busy'
  },
  {
    id: 'virginia',
    name: '弗吉尼亚 · 美东干线',
    region: 'US-East',
    coords: [-77.4, 39.0],
    loadPercent: 75,
    pflops: 312.4,
    latencyMs: 17.5,
    bandwidthGbps: 1190,
    status: 'healthy'
  },
  {
    id: 'sao-paulo',
    name: '圣保罗 · 南美边缘',
    region: 'SA-East',
    coords: [-46.6, -23.5],
    loadPercent: 54,
    pflops: 118.2,
    latencyMs: 29.8,
    bandwidthGbps: 460,
    status: 'degraded'
  }
];

export const DISPATCH_ROUTES: readonly DispatchRoute[] = [
  { fromId: 'shanghai', toId: 'tokyo', throughputGbps: 420 },
  { fromId: 'shanghai', toId: 'singapore', throughputGbps: 385 },
  { fromId: 'tokyo', toId: 'silicon-valley', throughputGbps: 510 },
  { fromId: 'silicon-valley', toId: 'virginia', throughputGbps: 640 },
  { fromId: 'virginia', toId: 'london', throughputGbps: 470 },
  { fromId: 'london', toId: 'frankfurt', throughputGbps: 530 },
  { fromId: 'frankfurt', toId: 'singapore', throughputGbps: 310 },
  { fromId: 'virginia', toId: 'sao-paulo', throughputGbps: 215 }
];

const clamp = (val: number, min: number, max: number): number => Math.min(max, Math.max(min, val));

const jitter = (base: number, amplitude: number): number =>
  base + (Math.random() * 2 - 1) * amplitude;

export const formatClockTime = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const formatFullTimestamp = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${formatClockTime(date)}`;
};

export function createInitialSnapshot(): TelemetrySnapshot {
  const now = Date.now();
  const trend: ThroughputPoint[] = [];

  for (let i = 11; i >= 0; i -= 1) {
    const t = new Date(now - i * 3000);
    trend.push({
      time: formatClockTime(t),
      inboundGbps: Math.round(jitter(6450, 420)),
      outboundGbps: Math.round(jitter(5920, 380)),
      p99LatencyMs: Number(jitter(18.4, 2.2).toFixed(1))
    });
  }

  const hubs = INITIAL_HUBS.map((item) => ({ ...item }));
  const totalPflops = Number(hubs.reduce((sum, item) => sum + item.pflops, 0).toFixed(1));
  const globalThroughputGbps = hubs.reduce((sum, item) => sum + item.bandwidthGbps, 0);

  return {
    totalPflops,
    pflopsDeltaPercent: 6.4,
    onlineNodes: 249,
    totalNodes: 252,
    globalThroughputGbps,
    p99LatencyMs: 18.2,
    hubs,
    routes: DISPATCH_ROUTES.map((item) => ({ ...item })),
    resources: [
      { name: '大模型推理', value: 41, color: '#00e5ff' },
      { name: '分布式训练', value: 26, color: '#3b82f6' },
      { name: '实时流计算', value: 16, color: '#10b981' },
      { name: '边缘缓存加速', value: 10, color: '#f59e0b' },
      { name: '热备冗余池', value: 7, color: '#64748b' }
    ],
    trend,
    healthCurrent: [92, 97, 86, 94, 89],
    healthBaseline: [84, 90, 80, 88, 82]
  };
}

export function stepTelemetrySnapshot(prev: TelemetrySnapshot): TelemetrySnapshot {
  const hubs: ComputeHub[] = prev.hubs.map((hub) => {
    const nextLoad = Math.round(clamp(jitter(hub.loadPercent, 4.5), 35, 96));
    const nextPflops = Number(clamp(jitter(hub.pflops, 14), 80, 440).toFixed(1));
    const nextLatency = Number(clamp(jitter(hub.latencyMs, 1.8), 9.5, 42).toFixed(1));
    const nextBandwidth = Math.round(clamp(jitter(hub.bandwidthGbps, 65), 320, 1720));
    const status: ComputeHub['status'] =
      nextLoad >= 88 ? 'busy' : nextLatency >= 28 ? 'degraded' : 'healthy';

    return {
      ...hub,
      loadPercent: nextLoad,
      pflops: nextPflops,
      latencyMs: nextLatency,
      bandwidthGbps: nextBandwidth,
      status
    };
  });

  const totalPflops = Number(hubs.reduce((sum, h) => sum + h.pflops, 0).toFixed(1));
  const globalThroughputGbps = hubs.reduce((sum, h) => sum + h.bandwidthGbps, 0);
  const avgLatency = hubs.reduce((sum, h) => sum + h.latencyMs, 0) / Math.max(hubs.length, 1);
  const p99LatencyMs = Number(clamp(jitter(avgLatency + 1.2, 1.4), 12.0, 34.0).toFixed(1));
  const onlineNodes = Math.round(clamp(jitter(249, 2), 245, 252));

  const nextPoint: ThroughputPoint = {
    time: formatClockTime(new Date()),
    inboundGbps: Math.round(clamp(globalThroughputGbps * 0.84, 4800, 9600)),
    outboundGbps: Math.round(clamp(globalThroughputGbps * 0.77, 4200, 8900)),
    p99LatencyMs
  };

  const nextTrend = [...prev.trend.slice(1), nextPoint];

  const healthCurrent = prev.healthCurrent.map((score) =>
    Math.round(clamp(jitter(score, 2.2), 75, 99))
  );

  return {
    ...prev,
    totalPflops,
    pflopsDeltaPercent: Number(clamp(jitter(prev.pflopsDeltaPercent, 0.8), -2.5, 14.8).toFixed(1)),
    onlineNodes,
    globalThroughputGbps,
    p99LatencyMs,
    hubs,
    trend: nextTrend,
    healthCurrent
  };
}

let alertSeed = 100;

const ALERT_TEMPLATES: ReadonlyArray<{ severity: AlertSeverity; text: string }> = [
  { severity: 'warn', text: 'GPU 推理队列负载超过 85%，已触发跨区弹性分流' },
  { severity: 'info', text: 'BGP 边缘路由自动收敛完成，跨洋 RTT 下降 3.4ms' },
  { severity: 'critical', text: '单条跨区骨干链路丢包率达到 1.4%，已切换至备纤通道' },
  { severity: 'info', text: '自动扩容 16 张算力卡并入推理池，健康检查通过' },
  { severity: 'warn', text: '边缘缓存命中率回落至 91.2%，触发预热刷新策略' }
];

export function createInitialAlerts(): AlertEvent[] {
  const now = Date.now();
  return [
    {
      id: 'evt-97',
      timestamp: formatClockTime(new Date(now - 9000)),
      hubName: '硅谷 · 美西算力池',
      severity: 'warn',
      message: 'GPU 推理队列负载达到 89%，已向弗吉尼亚干线自动分流 18%',
      acknowledged: false
    },
    {
      id: 'evt-98',
      timestamp: formatClockTime(new Date(now - 6000)),
      hubName: '圣保罗 · 南美边缘',
      severity: 'critical',
      message: '跨区 RTT 升至 29.8ms，备用海底光缆路由已接管流量',
      acknowledged: false
    },
    {
      id: 'evt-99',
      timestamp: formatClockTime(new Date(now - 3000)),
      hubName: '上海 · 华东核心',
      severity: 'info',
      message: '完成新一轮推理集群热升级，零请求中断',
      acknowledged: true
    }
  ];
}

export function createNextAlert(hubs: readonly ComputeHub[]): AlertEvent {
  alertSeed += 1;
  const hubIndex = Math.floor(Math.random() * hubs.length);
  const tplIndex = Math.floor(Math.random() * ALERT_TEMPLATES.length);
  const pickedHub = hubs[hubIndex] ?? INITIAL_HUBS[0];
  const pickedTpl = ALERT_TEMPLATES[tplIndex] ?? ALERT_TEMPLATES[0];

  return {
    id: `evt-${alertSeed}`,
    timestamp: formatClockTime(new Date()),
    hubName: pickedHub ? pickedHub.name : '全球骨干节点',
    severity: pickedTpl ? pickedTpl.severity : 'info',
    message: pickedTpl ? pickedTpl.text : '集群遥测心跳正常',
    acknowledged: false
  };
}
