export type ShaderThemeKey = 'aurora' | 'solar' | 'nebula';

export interface ShaderThemePalette {
  label: string;
  core: string;
  rim: string;
  accent: string;
  ring: string;
  particlePrimary: string;
  particleSecondary: string;
}

export const SHADER_THEMES: Record<ShaderThemeKey, ShaderThemePalette> = {
  aurora: {
    label: '极光青',
    core: '#091b36',
    rim: '#22d3ee',
    accent: '#38bdf8',
    ring: '#0ea5e9',
    particlePrimary: '#22d3ee',
    particleSecondary: '#818cf8'
  },
  solar: {
    label: '熔岩琥珀',
    core: '#24110b',
    rim: '#f59e0b',
    accent: '#fb7185',
    ring: '#f97316',
    particlePrimary: '#fbbf24',
    particleSecondary: '#fb7185'
  },
  nebula: {
    label: '星云紫',
    core: '#170d33',
    rim: '#c084fc',
    accent: '#2dd4bf',
    ring: '#a855f7',
    particlePrimary: '#c084fc',
    particleSecondary: '#2dd4bf'
  }
};

export const CORE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying float vDisplacement;
  varying vec3 vLocalPos;

  void main() {
    float waveA = sin(position.x * 3.2 + uTime * 1.35) * cos(position.y * 2.8 - uTime * 1.05);
    float waveB = sin(position.z * 3.6 + uTime * 0.95) * 0.55;
    float displacement = (waveA + waveB) * uWaveAmp;

    vec3 displaced = position + normal * displacement;
    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);

    vLocalPos = position;
    vDisplacement = displacement;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uFresnelPower;
  uniform vec3 uColorCore;
  uniform vec3 uColorRim;
  uniform vec3 uColorAccent;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying float vDisplacement;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, uFresnelPower);

    // 精密经纬扫描带
    float scanLine = smoothstep(0.92, 1.0, abs(sin(vLocalPos.y * 16.0 - uTime * 1.8)));
    float energyBand = smoothstep(-0.18, 0.28, vDisplacement);

    vec3 baseColor = mix(uColorCore, uColorAccent, energyBand * 0.58);
    vec3 finalColor = mix(baseColor, uColorRim, clamp(fresnel * 1.15, 0.0, 1.0));
    finalColor += uColorRim * scanLine * 0.28;
    finalColor += uColorAccent * pow(fresnel, 3.0) * 0.45;

    gl_FragColor = vec4(finalColor, 0.96);
  }
`;

export const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;

    vec3 pos = position;
    float drift = sin(uTime * 0.6 + position.x * 1.7 + position.z * 1.3) * 0.08;
    pos.y += drift;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aScale * uPixelRatio * (18.0 / max(-mvPosition.z, 1.0)), 1.5, 10.0);
    vAlpha = smoothstep(14.0, 3.0, -mvPosition.z) * 0.85;
  }
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float strength = pow(1.0 - dist * 2.0, 2.0);
    gl_FragColor = vec4(vColor, strength * vAlpha);
  }
`;
