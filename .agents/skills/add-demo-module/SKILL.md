---
name: add-demo-module
description: >-
  Use this skill when the user asks to add a new technical demo category or demo
  page to this Vue 3 + TypeScript + Vite workbench under src/demos/. Enforces
  strict zero-coupling isolation between demo modules, automatic glob registration,
  KeepAlive name alignment, multi-device responsiveness, and full lint/type checks.
---

# Add Technical Demo Module Workflow

Follow these steps to add an isolated, maintainable technical Demo module (or extend an existing one with a new page).

## 1. Strict Isolation Rule (Zero Cross-Demo Coupling)

- Every technology domain lives exclusively under `src/demos/<tech>/` (`kebab-case` or lowercase folder name, e.g., `src/demos/echarts/`).
- Demo code may import shared infrastructure (`@/api/*`, `@/components/*`, `@/composables`, `@/store/*`, `@/utils/*`, `@/config`) and files inside its **own** `src/demos/<tech>/` directory.
- **NEVER** import files from another demo directory (`src/demos/<otherTech>/`). Deleting a single `src/demos/<tech>/` folder must leave the rest of the repository compiling cleanly with zero errors.

## 2. Create Module Metadata (`src/demos/<tech>/meta.ts`)

Export a default `DemoModuleDefinition` matching `src/demos/types.ts`:
```ts
import type { DemoModuleDefinition } from '../types';

const myDemoModule: DemoModuleDefinition = {
  id: 'my-tech',
  title: '技术菜单名称',
  badge: 'Tag',
  order: 6,
  description: '一句话概括该技术模块的核心学习点',
  pages: [
    {
      path: 'basic',
      name: 'MyTechBasicDemo',
      title: '基础用法示例',
      description: '示例页核心内容说明',
      component: () => import('./views/BasicDemo.vue')
    }
  ]
};

export default myDemoModule;
```
- **Do NOT** edit `src/router/index.ts` or `SidebarMenu.vue` — `src/demos/registry.ts` automatically discovers `./*/meta.ts` via `import.meta.glob`, registers routes, builds the sidebar menu, updates breadcrumbs, and splits `demo-<tech>` chunks in Vite.
- **Do NOT** wrap `component` in `defineAsyncComponent(...)`.

## 3. Create View SFC (`src/demos/<tech>/views/<Name>.vue`)

- Must declare `defineOptions({ name: '<ExactRouteName>' })` matching `page.name` in `meta.ts` so multi-tab `<KeepAlive>` caching, tab close cleanup, and right-click local refresh work accurately.
- Prefer `<CommonPageCard>` for consistent spacing and PC / Tablet / Mobile responsiveness (no hardcoded oversized widths, touch targets `>= 44px`).
- Follow ESLint (`script -> template -> style`, `<script setup lang="ts">`, no `v-html`, `import type`), Stylelint (`recess-order`, max nesting 4), and security baselines.

## 4. Validate (Do Not Commit)

1. Run `npm run check` (`eslint` + dual `type-check` + `stylelint` + `prettier --check`) — `0` errors/warnings.
2. Run `npm run build` — verify `demo-<tech>` chunk builds cleanly without circular dependency warnings.
3. Never run `git commit` or `git push`.
