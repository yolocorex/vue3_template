---
name: scaffold-page
description: >-
  Use this skill when the user asks to create a new page, view, or demo screen
  and register its route in this Vue 3 + TypeScript + Vite template. Enforces
  page directory chunking, Vue Router lazy loading, responsive multi-device layout,
  security boundaries, and style/TS lint checks.
---

# Scaffold Page Workflow

Follow these steps to add a new page and register its route cleanly in this project.

## 1. Confirm Inputs

Before writing code, identify:
- Page name in `PascalCase` (e.g., `UserManage`, `Dashboard`)
- Route path (e.g., `/user-manage`) and page title (`meta.title`)
- Whether the route requires login (`meta.requiresAuth: true`)
- Whether the page needs local loading (`useLocalLoading`) or global loading

## 2. Create the Page SFC

Create `src/pages/<PascalName>/index.vue`:
- Directory name **must** be `PascalCase` so Vite `manualChunks` splits it into `page-<lowercase>`.
- Use `<script lang="ts" setup>` and declare component name via `defineOptions({ name: '<PascalName>Page' })`.
- Rely on Auto-Import for `vue` / `vue-router` / `pinia` / Element Plus APIs; import types strictly with `import type`.
- **Responsive & cross-browser requirements (mandatory)**:
  - Must work cleanly across **PC (`>=1200px`), Tablet/iPad (`768px~1199px`), and Mobile (`<768px`)** with zero horizontal overflow.
  - Never hardcode oversized fixed widths (such as `width: 500px`); use fluid containers (`width: 100%; max-width: ...`), Flex/Grid, and UnoCSS responsive prefixes (`sm:` / `md:` / `lg:`) or `@media` queries.
  - Keep touch targets at least `44px x 44px` on mobile and avoid unprefixed/unfallback experimental CSS.
- **Stylelint compliance**:
  - Use `<style lang="scss" scoped>`, no ID selectors, `camelCase` or `kebab-case` class names, and logical property ordering (layout -> box model -> typography -> background -> animation).
- **Security**:
  - Never render unsanitized HTML with `v-html`; treat client-side auth/role visibility as UX only.

## 3. Register the Route

Edit `src/router/index.ts`:
- Use standard Vue Router lazy loading:
  ```ts
  {
    path: '/<route-path>',
    name: '<PascalName>',
    component: () => import('@/pages/<PascalName>/index.vue'),
    meta: {
      title: '<Page Title>',
      requiresAuth: false // set true when authentication is required
    }
  }
  ```
- **Do NOT wrap** route components in `defineAsyncComponent(...)`.
- If the page is protected, remind the user that backend APIs must independently verify identity and resource ownership (anti-IDOR).

## 4. Validate (Do Not Commit)

Run all checks and report results:
1. `npm run lint`
2. `npx vue-tsc --noEmit`
3. `npx stylelint "src/pages/<PascalName>/index.vue"` (note any pre-existing SCSS `@apply` config conflict separately from new issues)
4. Verify no auto-generated files (`src/types/auto-imports.d.ts`, `src/types/components.d.ts`, `.eslintrc-auto-import.json`) were manually edited, and **never** run `git commit` or `git push`.
