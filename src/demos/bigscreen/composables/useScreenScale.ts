import type { Ref } from 'vue';

export type ScreenLayoutMode = 'responsive' | 'scale';

export interface UseScreenScaleOptions {
  designWidth?: number;
  designHeight?: number;
  containerRef: Ref<HTMLElement | null>;
  fullscreenTargetRef: Ref<HTMLElement | null>;
}

export function useScreenScale(options: UseScreenScaleOptions) {
  const designWidth = options.designWidth ?? 1920;
  const designHeight = options.designHeight ?? 1080;

  const layoutMode = ref<ScreenLayoutMode>('responsive');
  const scaleRatio = ref(1);
  const isNativeFullscreen = ref(false);
  const isPseudoFullscreen = ref(false);

  const isFullscreen = computed(() => isNativeFullscreen.value || isPseudoFullscreen.value);

  let resizeObserver: ResizeObserver | null = null;
  let scaleRafId: number | null = null;

  const recalcScale = () => {
    const container = options.containerRef.value;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ratioX = rect.width / designWidth;
    const ratioY = rect.height / designHeight;
    scaleRatio.value = Math.max(0.12, Math.min(ratioX, ratioY));
  };

  const scheduleRecalcScale = () => {
    if (scaleRafId !== null) {
      window.cancelAnimationFrame(scaleRafId);
    }
    scaleRafId = window.requestAnimationFrame(() => {
      scaleRafId = null;
      recalcScale();
    });
  };

  const exitFullscreenIfActive = () => {
    if (scaleRafId !== null) {
      window.cancelAnimationFrame(scaleRafId);
      scaleRafId = null;
    }
    if (isPseudoFullscreen.value) {
      isPseudoFullscreen.value = false;
    }
    const target = options.fullscreenTargetRef.value;
    if (target && document.fullscreenElement === target) {
      void document.exitFullscreen().catch(() => {
        isNativeFullscreen.value = false;
      });
    }
  };

  const handleFullscreenChange = () => {
    const target = options.fullscreenTargetRef.value;
    isNativeFullscreen.value = Boolean(target && document.fullscreenElement === target);
    if (!isNativeFullscreen.value && isPseudoFullscreen.value) {
      isPseudoFullscreen.value = false;
    }
    scheduleRecalcScale();
  };

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && isPseudoFullscreen.value) {
      isPseudoFullscreen.value = false;
      scheduleRecalcScale();
    }
  };

  const setLayoutMode = (mode: ScreenLayoutMode) => {
    layoutMode.value = mode;
    void nextTick(() => {
      recalcScale();
    });
  };

  const toggleFullscreen = async () => {
    const target = options.fullscreenTargetRef.value;
    if (!target) return;

    if (isNativeFullscreen.value) {
      try {
        await document.exitFullscreen();
      } catch {
        isNativeFullscreen.value = false;
      }
      return;
    }

    if (isPseudoFullscreen.value) {
      isPseudoFullscreen.value = false;
      scheduleRecalcScale();
      return;
    }

    if (typeof target.requestFullscreen === 'function') {
      try {
        await target.requestFullscreen();
        return;
      } catch {
        // 部分嵌入式 WebView 或无权限上下文不支持原生 Fullscreen，降级为视口覆盖伪全屏
      }
    }

    isPseudoFullscreen.value = true;
    scheduleRecalcScale();
  };

  const scaledStageStyle = computed(() => {
    if (layoutMode.value !== 'scale') return {};
    return {
      width: `${designWidth}px`,
      height: `${designHeight}px`,
      transform: `scale(${scaleRatio.value.toFixed(4)})`
    };
  });

  onMounted(() => {
    recalcScale();
    if (typeof ResizeObserver !== 'undefined' && options.containerRef.value) {
      resizeObserver = new ResizeObserver(() => {
        recalcScale();
      });
      resizeObserver.observe(options.containerRef.value);
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeydown);
  });

  onDeactivated(() => {
    exitFullscreenIfActive();
  });

  onBeforeUnmount(() => {
    exitFullscreenIfActive();
    resizeObserver?.disconnect();
    resizeObserver = null;
    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    window.removeEventListener('keydown', handleKeydown);
  });

  return {
    designWidth,
    designHeight,
    layoutMode,
    scaleRatio,
    isFullscreen,
    isPseudoFullscreen,
    scaledStageStyle,
    setLayoutMode,
    toggleFullscreen,
    recalcScale
  };
}
