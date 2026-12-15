# AGENTS.md — AI 研发协作规范

> 定位：Vue 3 + TypeScript + Vite 企业级工程化模板仓库（承载工程化配置、封装类、通用组件与技术 Demo，供后续项目初始化或参考）。完整架构说明见 `docs/PROJECT_GUIDE.md`。

## 1. 绝对红线（不可违反）

- **禁止 Git 提交与推送**：严禁执行 `git commit`、`git push`、`git tag`、`git rebase` 或任何推送到远程平台的操作；所有 Git 提交仅由用户本人执行。只读 Git 命令（如 `git status`、`git diff`、`git log`）允许使用。
- **跨平台命令约束**：统一使用 `npm`（基于 `package-lock.json`），禁止混用 `pnpm`/`yarn` 生成额外锁文件；所有脚本与命令必须兼容 **Windows（PowerShell/CMD）与 macOS**，严禁引入 Unix 专属命令（如 `lsof`、`xargs`、`kill`、`rm -rf`、`${VAR:-default}`）。
- **安全与防越权基线**：
  - 前端路由守卫与按钮权限仅作 UX 引导，严禁将前端校验当作安全边界；涉及资源归属/角色权限的操作必须依赖后端基于登录态独立鉴权（防水平/垂直越权 IDOR），不得由前端伪造/透传高危身份参数（如 `userId`、`role`）。
  - 禁止不经白名单消毒的 `v-html`；禁止将 Token 存入 `localStorage`/`sessionStorage`、打印到 `console` 或硬编码在仓库中；接口与 WebSocket 鉴权禁止在 URL query 中明文透传长期敏感凭据（WebSocket 已通过首包 `AUTH` 帧鉴权）。
  - 采用**内存短效 `accessToken` + `HttpOnly` Cookie 长效 Refresh Token** 架构：认证类接口（登录/注册/登出）须传 `withCredentials: true` 与 `skipAuthRefresh: true`；401 刷新失败或登出必须统一调用 `useUserStore().clearAuth({ broadcast: true })` 清理内存态、清空缓存、取消 pending 请求、关闭活跃 SSE 流、销毁 WebSocket 并同步其他标签页。
- **严禁手改自动生成文件**：禁止直接编辑 `src/types/auto-imports.d.ts`、`src/types/components.d.ts`、`.eslintrc-auto-import.json`（均由 Vite 插件生成）。

## 2. 常用命令与环境注意点

| 用途 | 命令 | 注意事项 |
| --- | --- | --- |
| 启动开发服务 | `npm run dev` / `dev:test` / `dev:pre` | 跨平台执行 `vite`（端口 `3000`），分别以 `--mode dev/test/pre` 读取 `.env.dev/.env.test/.env.pre` |
| 构建打包 | `npm run build:test` / `build:pre` / `build` | 均依次执行 `lint` → `type-check` → `lint:style` → `vite build`（分别 `--mode test/pre/pro`，统一输出至 `dist/`） |
| 预览产物 | `npm run preview` / `preview:test` / `preview:pre` | 需先完成对应环境构建（分别 `--mode pro/test/pre`） |
| ESLint 校验 / 修复 | `npm run lint` / `npm run lint:fix` | 规则入口 `eslint.config.js` |
| TS 类型检查（必跑） | `npm run type-check` | 执行 `vue-tsc --noEmit && tsc -p tsconfig.node.json --noEmit`，覆盖应用与 Node 构建配置 |
| 样式检查 / 修复（必跑） | `npm run lint:style` / `npm run lint:style:fix` | 规则入口 `stylelint.config.js` |
| 格式化 / 只读检查 | `npm run format` / `npm run format:check` | Prettier 配置见 `.prettierrc` |
| 全套静态门禁 | `npm run check` | 依次执行 `lint` → `type-check` → `lint:style` → `format:check` |

## 3. 核心技术约定

- **技术栈**：Vue 3.5（`<script setup lang="ts">` + `defineOptions`）、Vue Router 5（`createWebHistory`）、Pinia 3（Setup Store）、Element Plus 2（按需引入）、UnoCSS 66（`presetUno` + `presetAttributify` + `transformer-directives`）、Sass、Axios 1、Vite 8、TS 6。
- **Auto-Import 边界**：`vue`、`vue-router`、`pinia` 与 `ElementPlusResolver` API 由 `unplugin-auto-import` 自动注入；Element Plus 组件/指令及 `src/components` 组件由 `unplugin-vue-components` 自动注册（开启 `directoryAsNamespace: true` 与 `collapseSamePrefixes: true`）。引入此前未用过的 Element Plus API 后需运行 Vite 刷新声明。
- **HTTP / SSE / WebSocket 封装（`src/api/`）**：
  - 业务层统一调用 `http.get/post/put/delete/patch` 或 `sse.get/post/connect`（组件内优先用 `useSSE` 自动清理），禁止直接 `import axios` 或裸调 `fetch`/`EventSource` 发业务请求。
  - 默认 HTTP 契约 `CommonResponse<T> = { code: string; message: string; data: T }`，以 `code === '200'` 为成功；`config.ignoreLoading` 默认 `true`；`customizeOpt.autoCancelRequests` 默认 `true`。
  - 仅在用户显式要求或后端契约变化时才修改 `src/api/{http,sse,websocket}/` 底层实现；`src/api/services/user/` 为模板参考示例，环境变量统一通过 `.env*` + `src/types/env.d.ts` + `src/config/index.ts` 管理。
- **兼容性与响应式硬要求**：
  - 兼容主流现代浏览器（Chrome / Edge / Safari / Firefox），遵循 `target: es2020`，慎用无降级的实验性 CSS/JS 特性。
  - **所有页面与业务组件必须具备响应式设计**，同时适配 **PC 大屏（>=1200px）、平板/iPad（768px~1199px）、手机移动端（<768px）**：禁止写死超出小屏的固定像素宽度（如 `width: 500px`），优先使用弹性容器（`width: 100%; max-width: ...`）、Flex/Grid、响应式断点（UnoCSS `sm:/md:/lg:` 或 `@media`）及安全触控热区（>=44px）。

## 4. 目录落位与命名规范

| 资产类型 | 标准路径 | 命名与编写约定 |
| --- | --- | --- |
| 技术 Demo | `src/demos/<tech>/meta.ts` + `views/<Name>.vue` | 自包含、**严禁跨 `src/demos/<other>` 互相导入**；`registry.ts` 自动注册菜单与路由；组件 `defineOptions({ name })` 须与 `meta.ts` 中 `name` 严格一致以支持 KeepAlive 与局部刷新 |
| 布局容器 | `src/layouts/<Name>Layout.vue` | 区分工作台多页签布局（`DefaultLayout`，含侧边栏、面包屑、页签栏）与纯净页（`BlankLayout`），勿将业务导航写死在 `App.vue` |
| 页面视图 | `src/pages/<PascalName>/index.vue` | 目录 `PascalCase`（对应 Vite 分包 `page-<name>`）；必须声明 `defineOptions({ name: '<Name>Page' })` |
| 路由注册 | `src/router/index.ts` | 懒加载必须写 `component: () => import('@/pages/...')`，**严禁**包裹 `defineAsyncComponent`；鉴权页标注 `meta: { requiresAuth: true, title: '...' }` |
| 通用组件 | `src/components/<Domain>/<Name>.vue` | `PascalCase`；利用 `collapseSamePrefixes` 避免冗余前缀；必须定义严格 `Props`/`Emits` TS 类型 |
| 全局类型 | `src/types/<name>.d.ts` | 集中存放环境变量、路由 `RouteMeta` 及自动生成声明，保持 `src/` 根目录整洁 |
| 业务 API | `src/api/services/<domain>/index.ts` + `types.ts` | 目录 `camelCase`；`types.ts` 成对组织 `Request`/`Response` 类型；在 `src/api/index.ts` 汇总导出 `<domain>Api` |
| Pinia Store | `src/store/<domain>.ts` | Setup Store 风格 `export const use<Name>Store = defineStore('<domain>', () => { ... })`；保存类实例/DOM/Socket 必须用 `shallowRef` 或 `markRaw` |
| 组合式函数 | `src/composables/use<Name>.ts` | `use` 前缀小驼峰，在 `src/composables/index.ts` 汇总导出；严禁混放在 `src/api/` 网络层 |
| 工具函数 | `src/utils/<module>.ts` | 纯函数优先（避免在箭头函数中使用 `this`），创建的 `ObjectURL`/定时器必须释放 |
| 全局样式 | `src/assets/styles/` | SCSS 使用 `@use ... as *`；跨主题/运行时变量暴露至 `:root` CSS 变量 |

## 5. 代码、样式与 TS 红线

- **TypeScript（`tsconfig.app.json`）**：`strict: true`、`noUncheckedIndexedAccess: true`（数组/字典下标访问必须判空）、`verbatimModuleSyntax: true`（纯类型导入强制 `import type`）、`allowJs: false`、`noUnusedLocals/Parameters: true`。
- **ESLint + Prettier**：`pluginVue` `flat/strongly-recommended` + 强制 `<script setup lang="ts">`、块顺序 `script → template → style`、类型化 `defineProps`/`defineEmits`、`vue/no-v-html: error`、`consistent-type-imports`、`eqeqeq`；格式遵循 2 空格、LF、单引号、分号、行宽 100、`trailingComma: "none"`、`arrowParens: "always"`。
- **Stylelint（`stylelint.config.js`）**：禁止 ID 选择器（`selector-max-id: 0`）；最大嵌套深度 `4`；放行 Vue `:deep`/`:global`/`:slotted` 与 `v-bind()`；类名符合 `^[a-z][a-zA-Z0-9_-]+$`；遵循块内顺序与逻辑属性顺序。
- **插件注册顺序**：`src/main.ts` 中保持 `normalize.css` → `uno.css` → `index.scss` 样式顺序，以及 `pinia` 先于 `router` 注册。

## 6. 工作流 Skills 索引

遇到对应高频任务时，按需读取并严格执行以下工作流 Skill：

- 新增技术 Demo 模块：`.agents/skills/add-demo-module/SKILL.md`
- 新建页面与路由：`.agents/skills/scaffold-page/SKILL.md`
- 新增接口模块与类型：`.agents/skills/add-api-service/SKILL.md`
- 新增 Pinia Store：`.agents/skills/add-pinia-store/SKILL.md`
- 交付前强制质量自检：`.agents/skills/pre-pr-check/SKILL.md`

## 7. 改后强制验证清单

每次完成代码修改（非纯文档变更）后，必须执行并汇报结果，**不要执行任何 Git 提交**：

1. **全套门禁**：`npm run check`（等价于 `lint` + `type-check` + `lint:style` + `format:check`，须全部 0 error 且不新增 warning）
2. **专项复核**：确认未手改自动生成文件、无 Unix 专属脚本、无越权/XSS 风险、页面在 PC/平板/移动端均无横向溢出。
