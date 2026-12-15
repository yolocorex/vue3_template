import type { DemoModuleDefinition } from '../types';

const webglDemoModule: DemoModuleDefinition = {
  id: 'webgl',
  title: 'WebGL 3D 渲染',
  badge: '3D',
  order: 6,
  description:
    'Three.js WebGL 场景管线、自定义 GLSL 着色器、轨道交互、DPR 适配与 KeepAlive 帧循环治理',
  pages: [
    {
      path: 'shader-lab',
      name: 'WebglShaderLabDemo',
      title: '3D 场景与 GLSL 着色器',
      description:
        '交互式体验 Three.js 场景管线、自定义 GLSL 谐波/菲涅尔着色器、性能 HUD 与 Context Lost 恢复',
      component: () => import('./views/ShaderLabDemo.vue')
    }
  ]
};

export default webglDemoModule;
