<script lang="ts" setup>
defineOptions({ name: 'WebglShaderLabDemo' });

import type {
  GeometryPreset,
  RenderMode,
  WebglSceneController,
  WebglTelemetry
} from '../engine/sceneController';
import { SHADER_THEMES } from '../engine/shaders';
import type { ShaderThemeKey } from '../engine/shaders';

const canvasHostRef = ref<HTMLElement | null>(null);
const controller = shallowRef<WebglSceneController | null>(null);
const engineLoading = ref(true);

let isUnmounted = false;
let isActive = true;
let initRafId: number | null = null;

const preset = ref<GeometryPreset>('icosahedron');
const renderMode = ref<RenderMode>('shader');
const theme = ref<ShaderThemeKey>('aurora');
const waveAmp = ref(0.14);
const fresnelPower = ref(2.4);
const rotationSpeed = ref(0.55);
const autoRotate = ref(true);
const userPaused = ref(false);

const telemetry = ref<WebglTelemetry>({
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  dpr: 1,
  width: 0,
  height: 0,
  status: 'paused'
});

const presetOptions: ReadonlyArray<{ value: GeometryPreset; label: string }> = [
  { value: 'icosahedron', label: '能量脉冲球' },
  { value: 'torusKnot', label: '环面扭结' },
  { value: 'octahedron', label: '多面拓扑体' }
];

const modeOptions: ReadonlyArray<{ value: RenderMode; label: string }> = [
  { value: 'shader', label: 'GLSL 着色器' },
  { value: 'pbr', label: 'PBR 金属' },
  { value: 'wireframe', label: '线框透视' }
];

const themeOptions: ReadonlyArray<{ value: ShaderThemeKey; label: string; color: string }> = (
  Object.keys(SHADER_THEMES) as ShaderThemeKey[]
).map((key) => ({
  value: key,
  label: SHADER_THEMES[key].label,
  color: SHADER_THEMES[key].rim
}));

const statusMeta = computed(() => {
  if (engineLoading.value) {
    return { label: '初始化 WebGL 引擎中…', tone: 'is-loading' };
  }
  switch (telemetry.value.status) {
    case 'running':
      return { label: '渲染运行中', tone: 'is-running' };
    case 'context-lost':
      return { label: 'Context Lost 恢复中…', tone: 'is-warn' };
    case 'unsupported':
      return { label: '当前环境不支持 WebGL', tone: 'is-error' };
    case 'paused':
    default:
      return { label: '已暂停（0 GPU 占用）', tone: 'is-paused' };
  }
});

const handleSelectPreset = (next: GeometryPreset) => {
  preset.value = next;
  controller.value?.setGeometryPreset(next);
};

const handleSelectMode = (next: RenderMode) => {
  renderMode.value = next;
  controller.value?.setRenderMode(next);
};

const handleSelectTheme = (next: ShaderThemeKey) => {
  theme.value = next;
  controller.value?.setTheme(next);
};

const handleTogglePause = () => {
  userPaused.value = !userPaused.value;
  controller.value?.setUserPaused(userPaused.value);
};

const handleToggleAutoRotate = () => {
  autoRotate.value = !autoRotate.value;
  controller.value?.setAutoRotate(autoRotate.value);
};

const handleResetCamera = () => {
  controller.value?.resetCamera();
};

const handleSimulateContextLoss = () => {
  controller.value?.simulateContextLoss();
};

watch(waveAmp, (val) => {
  controller.value?.setWaveAmp(val);
});

watch(fresnelPower, (val) => {
  controller.value?.setFresnelPower(val);
});

watch(rotationSpeed, (val) => {
  controller.value?.setRotationSpeed(val);
});

const handleVisibilityChange = () => {
  controller.value?.setLifecyclePaused(!isActive || document.hidden);
};

onMounted(() => {
  isUnmounted = false;
  isActive = true;
  document.addEventListener('visibilitychange', handleVisibilityChange);

  // 让出首帧完成页面外壳与控制面板绘制，再异步按需加载 Three.js 引擎，消除点击菜单假死感
  initRafId = window.requestAnimationFrame(() => {
    initRafId = null;
    void (async () => {
      try {
        const { WebglSceneController: SceneController } = await import('../engine/sceneController');
        if (isUnmounted || !canvasHostRef.value) return;

        const instance = new SceneController({
          container: canvasHostRef.value,
          onTelemetry: (next) => {
            telemetry.value = next;
          }
        });

        // 同步加载期间用户可能已调整过的交互参数
        instance.setGeometryPreset(preset.value);
        instance.setRenderMode(renderMode.value);
        instance.setTheme(theme.value);
        instance.setWaveAmp(waveAmp.value);
        instance.setFresnelPower(fresnelPower.value);
        instance.setRotationSpeed(rotationSpeed.value);
        instance.setAutoRotate(autoRotate.value);
        if (userPaused.value) {
          instance.setUserPaused(true);
        }
        if (!isActive || document.hidden) {
          instance.setLifecyclePaused(true);
        }

        controller.value = instance;
      } catch {
        telemetry.value = { ...telemetry.value, status: 'unsupported' };
      } finally {
        engineLoading.value = false;
      }
    })();
  });
});

onActivated(() => {
  isActive = true;
  controller.value?.setLifecyclePaused(document.hidden);
});

onDeactivated(() => {
  isActive = false;
  controller.value?.setLifecyclePaused(true);
});

onBeforeUnmount(() => {
  isUnmounted = true;
  isActive = false;
  if (initRafId !== null) {
    window.cancelAnimationFrame(initRafId);
    initRafId = null;
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  controller.value?.dispose();
  controller.value = null;
});
</script>

<template>
  <div class="webgl-lab">
    <header class="lab-header">
      <div class="header-copy">
        <span class="header-eyebrow">THREE.JS · CUSTOM GLSL · ORBIT ENGINE</span>
        <h1 class="header-title">WebGL 3D 渲染与着色器实验室</h1>
        <p class="header-subtitle">
          独立拆包（<code>vendor-three</code> + <code>demo-webgl</code>），演示自定义 GLSL
          谐波位移/菲涅尔着色器、DPR 上限治理、KeepAlive 帧休眠与 WebGL Context Lost 自动恢复。
        </p>
      </div>

      <div class="status-pill" :class="statusMeta.tone" role="status">
        <span class="status-dot"></span>
        <span>{{ statusMeta.label }}</span>
      </div>
    </header>

    <div class="lab-workspace">
      <section class="viewport-stage" aria-label="WebGL 3D 渲染舞台">
        <div ref="canvasHostRef" class="canvas-host"></div>

        <div v-if="engineLoading" class="fallback-overlay">
          <span class="loader-ring" aria-hidden="true"></span>
          <p class="fallback-title">正在加载 Three.js WebGL 渲染引擎…</p>
          <p class="fallback-desc">按需加载独立 3D 模块并编译自定义 GLSL 着色器</p>
        </div>

        <div v-else-if="telemetry.status === 'unsupported'" class="fallback-overlay">
          <p class="fallback-title">未能初始化 WebGL 上下文</p>
          <p class="fallback-desc">请确认浏览器已开启硬件加速或支持 WebGL 渲染管线。</p>
        </div>

        <div v-else-if="telemetry.status === 'context-lost'" class="fallback-overlay">
          <p class="fallback-title">检测到 WebGL Context Lost</p>
          <p class="fallback-desc">已阻断默认异常并暂停帧循环，正在等待 GPU 上下文自动重建恢复…</p>
        </div>

        <div class="hud-bar" aria-label="实时渲染性能遥测">
          <div class="hud-item">
            <span class="hud-label">FPS</span>
            <strong class="hud-value">{{ telemetry.fps }}</strong>
          </div>
          <div class="hud-item">
            <span class="hud-label">DRAW CALLS</span>
            <strong class="hud-value">{{ telemetry.drawCalls }}</strong>
          </div>
          <div class="hud-item">
            <span class="hud-label">TRIANGLES</span>
            <strong class="hud-value">{{ telemetry.triangles.toLocaleString() }}</strong>
          </div>
          <div class="hud-item">
            <span class="hud-label">DPR</span>
            <strong class="hud-value">{{ telemetry.dpr.toFixed(1) }}x</strong>
          </div>
        </div>

        <div class="viewport-hint">左键拖拽旋转 · 滚轮缩放视角</div>
      </section>

      <aside class="control-dock" aria-label="着色器与场景控制面板">
        <div class="control-group">
          <span class="group-label">几何体预设</span>
          <div class="segmented-grid">
            <button
              v-for="item in presetOptions"
              :key="item.value"
              class="pill-btn"
              :class="{ 'is-active': preset === item.value }"
              type="button"
              @click="handleSelectPreset(item.value)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div class="control-group">
          <span class="group-label">材质渲染模式</span>
          <div class="segmented-grid">
            <button
              v-for="item in modeOptions"
              :key="item.value"
              class="pill-btn"
              :class="{ 'is-active': renderMode === item.value }"
              type="button"
              @click="handleSelectMode(item.value)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div class="control-group">
          <span class="group-label">光谱配色方案</span>
          <div class="segmented-grid">
            <button
              v-for="item in themeOptions"
              :key="item.value"
              class="pill-btn theme-btn"
              :class="{ 'is-active': theme === item.value }"
              type="button"
              @click="handleSelectTheme(item.value)"
            >
              <span class="theme-swatch" :style="{ backgroundColor: item.color }"></span>
              <span>{{ item.label }}</span>
            </button>
          </div>
        </div>

        <div class="control-group sliders-group">
          <label class="slider-row">
            <span class="slider-head">
              <span>GLSL 波纹振幅 (uWaveAmp)</span>
              <strong class="mono-num">{{ waveAmp.toFixed(2) }}</strong>
            </span>
            <input
              v-model.number="waveAmp"
              class="range-input"
              type="range"
              min="0"
              max="0.32"
              step="0.01"
              :disabled="renderMode !== 'shader'"
            />
          </label>

          <label class="slider-row">
            <span class="slider-head">
              <span>菲涅尔边缘光 (uFresnelPower)</span>
              <strong class="mono-num">{{ fresnelPower.toFixed(1) }}</strong>
            </span>
            <input
              v-model.number="fresnelPower"
              class="range-input"
              type="range"
              min="1.0"
              max="5.0"
              step="0.1"
              :disabled="renderMode !== 'shader'"
            />
          </label>

          <label class="slider-row">
            <span class="slider-head">
              <span>轨道自转速率</span>
              <strong class="mono-num">{{ rotationSpeed.toFixed(2) }}</strong>
            </span>
            <input
              v-model.number="rotationSpeed"
              class="range-input"
              type="range"
              min="0"
              max="2.0"
              step="0.05"
            />
          </label>
        </div>

        <div class="action-grid">
          <button class="action-btn is-primary" type="button" @click="handleTogglePause">
            {{ userPaused ? '恢复帧渲染' : '暂停帧渲染' }}
          </button>
          <button class="action-btn" type="button" @click="handleToggleAutoRotate">
            {{ autoRotate ? '关闭自转' : '开启自转' }}
          </button>
          <button class="action-btn" type="button" @click="handleResetCamera">重置视角</button>
          <button
            class="action-btn is-warn"
            type="button"
            :disabled="telemetry.status === 'context-lost' || telemetry.status === 'unsupported'"
            @click="handleSimulateContextLoss"
          >
            测试 Context Lost
          </button>
        </div>
      </aside>
    </div>

    <section class="engineering-notes" aria-label="WebGL 工程化要点">
      <article class="note-card">
        <h2 class="note-title">非响应式实例隔离</h2>
        <p class="note-desc">
          通过 <code>shallowRef</code> 持有 <code>WebglSceneController</code>，避免 Vue Proxy
          深度劫持 <code>WebGLRenderer</code> 与场景图对象导致渲染掉帧。
        </p>
      </article>
      <article class="note-card">
        <h2 class="note-title">KeepAlive 后台零耗电</h2>
        <p class="note-desc">
          联动 <code>onActivated</code> / <code>onDeactivated</code> 与页面
          <code>visibilitychange</code>，切出页签后立即取消 <code>requestAnimationFrame</code>。
        </p>
      </article>
      <article class="note-card">
        <h2 class="note-title">严格 GPU 显存释放</h2>
        <p class="note-desc">
          关闭页签触发 <code>dispose()</code> 时遍历释放所有 <code>BufferGeometry</code>、
          <code>Material</code>、<code>OrbitControls</code> 并移除事件监听与 Canvas 节点。
        </p>
      </article>
    </section>
  </div>
</template>

<style lang="scss" scoped>
.webgl-lab {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.lab-header {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 16px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  color: #e2e8f0;
  background: linear-gradient(135deg, #071022 0%, #0d1b36 100%);
  border: 1px solid #1d2d4a;
  border-radius: 12px;

  @media (width <= 767px) {
    padding: 12px;
  }
}

.header-copy {
  flex: 1;
  min-width: 240px;
}

.header-eyebrow {
  display: inline-block;
  margin-bottom: 3px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  font-weight: 600;
  color: #22d3ee;
  letter-spacing: 0.12em;
}

.header-title {
  margin: 0 0 3px;
  font-size: clamp(18px, 2.2vw, 22px);
  font-weight: 700;
  line-height: 1.25;
  color: #f8fafc;
}

.header-subtitle {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #94a3b8;
}

.status-pill {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  min-height: 36px;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: 999px;
}

.status-dot {
  width: 8px;
  height: 8px;
  background: currentcolor;
  border-radius: 50%;
}

.status-pill.is-loading {
  color: #38bdf8;
  background: rgb(56 189 248 / 14%);
  border-color: rgb(56 189 248 / 38%);
}

.status-pill.is-running {
  color: #34d399;
  background: rgb(16 185 129 / 14%);
  border-color: rgb(52 211 153 / 35%);
}

.status-pill.is-paused {
  color: #94a3b8;
  background: rgb(148 163 184 / 12%);
  border-color: rgb(148 163 184 / 28%);
}

.status-pill.is-warn {
  color: #fbbf24;
  background: rgb(245 158 11 / 16%);
  border-color: rgb(251 191 36 / 40%);
}

.status-pill.is-error {
  color: #f87171;
  background: rgb(239 68 68 / 16%);
  border-color: rgb(248 113 113 / 40%);
}

.lab-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 12px;
  align-items: stretch;

  @media (width <= 1199px) {
    grid-template-columns: 1fr;
  }
}

.viewport-stage {
  position: relative;
  height: clamp(360px, calc(100dvh - 320px), 640px);
  min-height: 360px;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 42%, rgb(14 165 233 / 18%), transparent 60%),
    linear-gradient(180deg, #050a14 0%, #081224 100%);
  border: 1px solid #1d2d4a;
  border-radius: 12px;

  @media (width <= 767px) {
    height: 340px;
    min-height: 340px;
  }
}

.canvas-host {
  width: 100%;
  height: 100%;
}

.fallback-overlay {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
  padding: 24px;
  text-align: center;
  background: rgb(6 11 22 / 86%);
  backdrop-filter: blur(4px);
}

.fallback-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #f8fafc;
}

.loader-ring {
  width: 34px;
  height: 34px;
  margin-bottom: 4px;
  border: 3px solid rgb(34 211 238 / 22%);
  border-top-color: #22d3ee;
  border-radius: 50%;
  animation: webgl-spin 0.85s linear infinite;
}

@keyframes webgl-spin {
  to {
    transform: rotate(360deg);
  }
}

.fallback-desc {
  margin: 0;
  font-size: 13px;
  color: #94a3b8;
}

.hud-bar {
  position: absolute;
  top: 14px;
  left: 14px;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  max-width: calc(100% - 28px);
  pointer-events: none;
}

.hud-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 78px;
  padding: 7px 11px;
  background: rgb(7 14 28 / 74%);
  border: 1px solid rgb(34 211 238 / 26%);
  border-radius: 8px;
  backdrop-filter: blur(6px);
}

.hud-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  color: #64748b;
  letter-spacing: 0.08em;
}

.hud-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #22d3ee;
}

.viewport-hint {
  position: absolute;
  right: 14px;
  bottom: 12px;
  z-index: 3;
  padding: 5px 10px;
  font-size: 11px;
  color: #94a3b8;
  pointer-events: none;
  background: rgb(7 14 28 / 68%);
  border: 1px solid rgb(148 163 184 / 20%);
  border-radius: 999px;
}

.control-dock {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  color: #e2e8f0;
  background: #0c1424;
  border: 1px solid #1d2d4a;
  border-radius: 12px;
}

.control-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.group-label {
  font-size: 12px;
  font-weight: 600;
  color: #94a3b8;
  letter-spacing: 0.04em;
}

.segmented-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.pill-btn {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 0 6px;
  font-size: 12px;
  font-weight: 500;
  color: #cbd5e1;
  cursor: pointer;
  background: #132038;
  border: 1px solid #1f3354;
  border-radius: 7px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;

  @media (width <= 767px) {
    min-height: 44px;
  }
}

.pill-btn:hover {
  color: #f8fafc;
  border-color: #38bdf8;
}

.pill-btn.is-active {
  color: #041322;
  background: #22d3ee;
  border-color: #22d3ee;
}

.theme-swatch {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border: 1px solid rgb(255 255 255 / 45%);
  border-radius: 50%;
}

.sliders-group {
  gap: 14px;
  padding-top: 4px;
}

.slider-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.slider-head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: #cbd5e1;
}

.mono-num {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  color: #22d3ee;
}

.range-input {
  width: 100%;
  height: 6px;
  accent-color: #22d3ee;
  cursor: pointer;
}

.range-input:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.action-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: auto;
}

.action-btn {
  min-height: 36px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: #e2e8f0;
  cursor: pointer;
  background: #132038;
  border: 1px solid #263d63;
  border-radius: 7px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;

  @media (width <= 767px) {
    min-height: 44px;
  }
}

.action-btn:hover:not(:disabled) {
  color: #22d3ee;
  border-color: #22d3ee;
}

.action-btn:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.action-btn.is-primary {
  color: #041322;
  background: #22d3ee;
  border-color: #22d3ee;
}

.action-btn.is-primary:hover:not(:disabled) {
  color: #041322;
  background: #67e8f9;
}

.action-btn.is-warn {
  color: #fbbf24;
  background: rgb(245 158 11 / 12%);
  border-color: rgb(251 191 36 / 38%);
}

.action-btn.is-warn:hover:not(:disabled) {
  color: #fef3c7;
  background: rgb(245 158 11 / 24%);
}

.engineering-notes {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;

  @media (width <= 1023px) {
    grid-template-columns: 1fr;
  }
}

.note-card {
  padding: 10px 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: 10px;
}

.note-title {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.note-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-regular);
}
</style>
