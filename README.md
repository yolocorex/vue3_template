# Vue 3 + TypeScript + Vite 企业级工程化模板

面向中大型前端项目的企业级 Vue 3 工程化基础模板与零耦合技术 Demo 工作台。内置多环境配置体系、双 Token 安全鉴权闭环、HTTP / Fetch SSE / WebSocket 三大通信封装、多布局多页签工作台、三端响应式基线、全链路质量门禁以及 AI 研发协作规范，既可作为团队技术参考基座，也可直接用于新项目初始化。

---

## 核心特性

- **双 Token 安全鉴权闭环**：短效 `Access Token` 仅驻留前端内存（零 `localStorage`/`sessionStorage` 落盘），长效 `Refresh Token` 托管于后端 `HttpOnly` Cookie；支持页面刷新静默恢复会话、并发 `401` 单飞刷新与请求自动重放、`BroadcastChannel` 多标签页登出同步以及防开放重定向校验。
- **企业级网络与实时通信三剑客**：
  - **HTTP（`src/api/http/`）**：基于 Axios 的适配器依赖注入与单向无环架构，内置规则预编译 + LRU 内存/Storage 多级缓存、304 协商缓存回退、`stableSerialize` 确定性同页防重与切页自动取消、可选瞬时故障指数退避重试、全局/局部 Loading 与结构化 `HttpError`。
  - **Fetch SSE（`src/api/sse/` + `useSSE`）**：基于原生 `fetch` + `ReadableStream`，突破 `EventSource` 限制，支持 `POST` JSON 请求与自定义 `Authorization` 请求头、WHATWG 增量流式解析、`Last-Event-ID` 断点续传、空闲假死检测、Jitter 指数退避、401 自动续期重连与组件卸载自动释放。
  - **WebSocket（`src/api/websocket/`）**：五层解耦、有限状态机管控，采用首包 `AUTH` 帧鉴权（URL 零明文凭据）、心跳假死检测、±20% Jitter 指数退避重连、离线有界 FIFO 队列、网络 `online`/`offline` 感知与频道订阅回调异常隔离。
- **多布局、多页签与明暗主题工作台**：内置 `DefaultLayout`（固定顶栏/面包屑/可拖拽调整宽度 180~420px 的独立滚动侧边栏 + 可拖拽/右键 6 项菜单多页签栏 + `KeepAlive` 局部无刷刷新 + `sessionStorage` 非敏感页签恢复 + 顶部极细路由进度条）、`BlankLayout`（登录页/404 纯净布局），以及基于 View Transitions API 的 1000ms 圆形波纹明暗主题切换（`themes.scss` + `store/theme.ts` + `useTheme` + `ThemeToggle`）。
- **零耦合技术 Demo 基座**：`src/demos/<tech>/` 通过 `meta.ts` 自描述与 `import.meta.glob` 自动注册侧边栏菜单和路由，Vite 按 `demo-<tech>` 自动拆包；严禁跨 Demo 互相引用，删除目录即可完整卸载。
- **多端响应式与现代浏览器兼容**：面向 PC 大屏（`>= 1200px`）、平板/iPad（`768px ~ 1199px`）与手机移动端（`< 768px`）全页面自适应，遵循 `es2020` 编译目标，兼容 Chrome / Edge / Safari / Firefox。
- **全链路质量门禁与 AI 协作**：ESLint 9 + `vue-tsc` + Stylelint 17 + Prettier 3 + Husky（`pre-commit` / `commit-msg` / `pre-push`）+ lint-staged + Commitlint；沉淀 [AGENTS.md](./AGENTS.md) 与 5 个高频工作流 Skills，兼顾团队协同与 AI 辅助开发。

---

## 技术栈与核心版本

| 类别 | 核心技术与版本 | 说明 |
| --- | --- | --- |
| **核心框架** | `Vue 3.5`、`TypeScript 6.0`、`Vite 8.0` | `<script setup lang="ts">` + `defineOptions`、支持 Vue JSX/TSX、严格 TS 模式（`strict` / `noUncheckedIndexedAccess` / `verbatimModuleSyntax`） |
| **路由与状态** | `Vue Router 5.0`、`Pinia 3.0` | `createWebHistory` 多布局嵌套路由 + 异步会话恢复守卫；Pinia 全面采用 Setup Store |
| **UI 与样式** | `Element Plus 2.13`、`UnoCSS 66.6`、`Sass 1.99`、`normalize.css` | 三插件协同自动导入与按需 CSS；UnoCSS 支持原子类、Attributify 与 `@apply` 指令 |
| **通信层** | `Axios 1.16` + 原生 `Fetch SSE` + 原生 `WebSocket` | 统一通过 `src/api/` 与 `src/composables/useSSE.ts` 调用，业务层零裸调 |
| **质量门禁** | `ESLint 9`、`Stylelint 17`、`Prettier 3`、`vue-tsc 3.2`、`Husky 9`、`lint-staged 17`、`Commitlint 21` | ESLint Flat Config、SCSS/Vue 样式门禁、Conventional Commits 提交校验 |
| **构建扩展（预留）** | `@sentry/vite-plugin`、`rollup-plugin-visualizer`、`vite-plugin-compression`、`rollup-plugin-external-globals` | 已安装并在 `vite.config.ts` 中注释预留，按生产发布需求按需开启 |

---

## 内置技术 Demo 导览

启动本地开发服务后，可在左侧菜单或首页总览卡片直接体验以下 7 个零耦合交互式技术模块（均位于 `src/demos/`）：

| 模块 | 路由路径 | 核心演示能力 |
| --- | --- | --- |
| **安全鉴权（`auth`）** | `/demos/auth/dual-token` | 内存短效 Access Token 注入、并发 401 单飞刷新重放、零 Storage 落盘核验 |
| **HTTP 请求封装（`http`）** | `/demos/http/request-features` | 内存 LRU 缓存命中、`stableSerialize` 请求指纹防重、结构化 `HttpError` 与局部 Loading |
| **SSE 流式通信（`sse`）** | `/demos/sse/fetch-stream` | `POST` JSON 流式打字机推流、`Last-Event-ID` 断点记录与主动中止 |
| **WebSocket 通信（`websocket`）** | `/demos/websocket/realtime-client` | `RetryStrategy` 随机抖动退避、`SubscriptionManager` 回调异常隔离与连接状态机 |
| **多端响应式与组件（`ui`）** | `/demos/ui/responsive-grid` | PC / 平板 / 移动端实时视口断点观测、无横向溢出流式栅格与安全触控热区 |
| **WebGL 3D 渲染（`webgl`）** | `/demos/webgl/shader-lab` | Three.js 场景管线、自定义 GLSL 谐波/菲涅尔着色器、轨道交互、DPR 限制、KeepAlive 帧休眠与 Context Lost 恢复 |
| **数据可视化大屏（`bigscreen`）** | `/demos/bigscreen/compute-command` | ECharts 按需引入、全球算力枢纽离线拓扑飞线、5 组实时联动图表、1920×1080 等比缩放与沉浸全屏 |

> 新增或移除技术 Demo 无需改动路由表或侧边栏代码，遵循 [add-demo-module](./.agents/skills/add-demo-module/SKILL.md) 规范在 `src/demos/<tech>/` 下维护即可。

---

## 环境要求与快速开始

### 环境要求

- **Node.js**：`>= 20.19.0`（推荐 `Node 24`，见 [.nvmrc](./.nvmrc)）
- **包管理器**：团队统一使用 **`npm >= 10.0.0`**（基于 `package-lock.json`），请勿混用 `pnpm` 或 `yarn`
- **跨平台支持**：所有脚本严格兼容 **Windows（PowerShell / CMD）** 与 **macOS**
- **推荐 IDE 插件**（已内置于 [.vscode/extensions.json](./.vscode/extensions.json) 与 [.vscode/settings.json](./.vscode/settings.json)）：Volar、ESLint、Stylelint、Prettier、EditorConfig、UnoCSS

### 快速启动

```bash
# 1. 安装依赖（自动触发 prepare 安装 Husky 钩子）
npm install

# 2. 启动本地开发服务（默认 --mode dev，端口 3000）
npm run dev

# 3. （可选，每人初始化执行一次）启用团队标准 Git Commit 模板
git config commit.template .gitmessage
```

### 本地开箱 Mock 演示与联调切换

- **开箱即用**：`.env.dev` 默认开启 `VITE_ENABLE_AUTH_MOCK=true`，由仅在开发期生效的 [build/plugins/mockAuthPlugin.ts](./build/plugins/mockAuthPlugin.ts)（`apply: 'serve'`，不进入生产包）在本地真实模拟 `HttpOnly` Refresh Cookie、Refresh Token Rotation 防重放、并发 401 刷新及 `/api/sse/demo` 流式推流。访问 `/login` 直接使用页面预填演示账号即可体验完整鉴权与 Demo 链路。
- **切换真实后端联调**：无需改动仓库受控文件，在项目根目录新建 `.env.dev.local`（已被 `.gitignore` 忽略），覆写以下变量即可无缝切换至 Vite 代理：

```dotenv
VITE_ENABLE_AUTH_MOCK=false
DEV_PROXY_TARGET=http://localhost:8090
```

---

## 常用命令速查

| 命令 | 用途说明 |
| --- | --- |
| `npm run dev` / `dev:test` / `dev:pre` | 启动本地开发服务（端口 `3000`），分别加载 `.env.dev` / `.env.test` / `.env.pre` |
| `npm run build:test` / `build:pre` / `build` | 多环境门禁构建：依次执行 `lint` → `type-check` → `lint:style` → `vite build`（输出至 `dist/`） |
| `npm run preview:test` / `preview:pre` / `preview` | 本地预览对应环境构建产物（需先完成对应 `build`） |
| `npm run check` | **一键全量静态门禁**（`lint` → `type-check` → `lint:style` → `format:check`） |
| `npm run lint` / `npm run lint:fix` | ESLint 9 静态代码检查 / 自动修复 |
| `npm run type-check` | 全量 TS 类型检查（覆盖 `tsconfig.app.json` 与 `tsconfig.node.json`） |
| `npm run lint:style` / `npm run lint:style:fix` | Stylelint 17 样式规范检查 / 自动修复 |
| `npm run format:check` / `npm run format` | Prettier 只读格式校验 / 一键格式化 |

---

## 多环境配置说明

环境变量按 Vite 标准优先级加载：`.env` → `.env.<mode>` → `.env.local` → `.env.<mode>.local`（所有 `*.local` 与密钥文件均由 `.gitignore` 排除，严禁提交真实密钥）。所有变量均在 [src/types/env.d.ts](./src/types/env.d.ts) 中声明类型，并由 [src/config/index.ts](./src/config/index.ts) 统一收敛导出。

| 环境变量 | 说明 |
| --- | --- |
| `VITE_APP_ENV` | 运行环境标识（`dev` / `test` / `pre` / `pro`） |
| `VITE_APP_TITLE` | 应用与页面标题后缀 |
| `VITE_API_BASE_URL` | HTTP / SSE 接口统一前缀（默认 `/api`） |
| `VITE_API_TIMEOUT` | HTTP 默认超时时间（毫秒，默认 `5000`） |
| `DEV_PROXY_TARGET` | 本地开发 Vite 代理目标后端地址（仅 Node 构建/开发服务可见，不打入客户端产物） |
| `VITE_AUTH_REFRESH_URL` | 静默刷新 Access Token 接口路径（默认 `/auth/refresh`） |
| `VITE_ENABLE_AUTH_MOCK` | 是否启用本地开发期双 Token & SSE Mock 插件（仅 `dev` 默认为 `true`，生产构建自动禁用） |
| `VITE_WS_URL` | WebSocket 服务端连接地址 |
| `VITE_BUILD_SOURCEMAP` | 构建期 Sourcemap 策略（`false` / `true` / `hidden` / `inline`） |

---

## 目录结构总览

```text
vue3_template_dev/
├── .agents/skills/                   # 团队共享 AI 高频工作流 Skills
├── .husky/                           # Git 钩子（pre-commit / commit-msg / pre-push）
├── .vscode/                          # 团队统一推荐插件与保存时格式化配置
├── build/plugins/                    # 开发/构建期自定义 Vite 插件（mockAuthPlugin.ts）
├── docs/PROJECT_GUIDE.md             # 完整架构手册（链路图、安全与响应式规范、治理记录）
├── public/                           # 原样拷贝的公共静态资源
├── src/
│   ├── api/
│   │   ├── http/                     # Axios 低耦合封装（client/refresh/request/cache/cancel/error/setup）
│   │   ├── sse/                      # Fetch ReadableStream SSE 封装（client/parser/error/setup）
│   │   ├── websocket/                # WebSocket 五层解耦封装（manager/strategies/subscription/singleton）
│   │   ├── services/                 # 业务域 API 与成对 Request/Response 类型（user 示例）
│   │   └── index.ts                  # 网络层统一出口
│   ├── assets/styles/                # 全局 SCSS 变量、:root CSS 变量与明暗主题表（themes.scss）
│   ├── components/                   # 自动注册通用组件（Common/ 与 Layout/，含 ThemeToggle）
│   ├── composables/                  # 组合式函数（useAutoCancelRequests / useLocalLoading / useSSE / useTheme / useRouteProgress）
│   ├── config/                       # 运行时配置单一出口
│   ├── demos/                        # 零耦合技术 Demo 模块（registry + auth/http/sse/websocket/ui/webgl/bigscreen）
│   ├── layouts/                      # 布局容器（DefaultLayout 多页签工作台 / BlankLayout 纯净页）
│   ├── pages/                        # 路由级页面视图（按目录名自动拆分为 page-<name> chunk）
│   ├── router/                       # 多布局路由表与异步会话恢复守卫
│   ├── store/                        # Pinia Setup Stores（user / loading / tabs / theme / websocket）
│   ├── types/                        # 全局类型声明（env / router / auto-imports / components）
│   ├── utils/                        # 纯函数通用工具类（debounce / downloadFile / isSafeRedirect / escapeHtml）
│   ├── App.vue                       # 根组件（全站 Loading、切页取消请求与路由出口）
│   └── main.ts                       # 应用入口与插件/客户端一次性装配
├── AGENTS.md                         # AI 研发协作规范与不可违反红线
├── vite.config.ts                    # 构建分包、代理、自动导入与插件总配置
├── uno.config.ts                     # UnoCSS 预设与指令配置
├── tsconfig.{json,app.json,node.json}# TypeScript 分层严格配置
├── eslint.config.js                  # ESLint 9 Flat Config
├── stylelint.config.js               # Stylelint 17 配置
└── commitlint.config.js              # Commitlint 21 校验规则
```

---

## 质量门禁与 Git 协作规范

- **三道自动化 Git 钩子（`.husky/`）**：
  - `pre-commit`：通过 `lint-staged` 对暂存区文件执行增量 ESLint / Stylelint / Prettier 修复与格式化；
  - `commit-msg`：通过 `commitlint` 强制校验 Conventional Commits（支持 `feat`/`fix`/`docs`/`style`/`refactor`/`perf`/`test`/`build`/`ci`/`chore`/`revert`，标题上限 100 字符，兼容中英混排）；
  - `pre-push`：推送前自动执行 `npm run type-check`，阻止 TS 类型错误进入远端分支。
- **推荐分支命名**：`main`（生产）、`pre`（预发）、`test`（测试）、`feat/<name>`、`fix/<name>`、`hotfix/<name>`、`refactor/<name>`。
- **自动生成文件提示**：`src/types/auto-imports.d.ts`、`src/types/components.d.ts` 与 `.eslintrc-auto-import.json` 由 Vite 插件自动维护，纳入 Git 追踪以保障开箱门禁通过，请勿手工修改。
- **严格 CSP 部署提示**：`index.html` 中内置了极简的首屏防闪烁（FOUC）主题初始化内联 `<script>`；若生产环境启用了禁止 `unsafe-inline` 的严格 Content-Security-Policy，请为该内联脚本配置 SHA-256 hash 或 nonce（或拆分为外部同步脚本加载）。

---

## 基于本模板初始化新项目

- **可直接复用的基础设施**：工程与门禁配置（`vite.config.ts`、`uno.config.ts`、`tsconfig.*.json`、`eslint.config.js`、`stylelint.config.js`、`commitlint.config.js`、`.prettierrc`、`.husky/`）、三大通信层（`src/api/{http,sse,websocket}/`）、布局与页签框架（`src/layouts/`、`src/components/Layout/`、`src/store/{loading,tabs,theme,websocket}.ts`）、通用组合式函数与工具（`src/composables/`、`src/utils/`）以及 `AGENTS.md` / `.agents/skills/`。
- **落地业务时按需替换/清理**：
  - 修改 `.env*` 中的应用标题、接口前缀、代理目标与 WebSocket 地址，并按需关闭 `VITE_ENABLE_AUTH_MOCK`；
  - 替换 `src/api/services/user/`、`src/store/user.ts` 及 `src/pages/{Home,Login,Profile}` 中的业务占位逻辑；
  - 若新项目不需要内置技术演示，可直接删除 `src/demos/` 下对应模块目录（零残留）。

---

## 文档与 AI 协作导航

- **完整架构手册**：[docs/PROJECT_GUIDE.md](./docs/PROJECT_GUIDE.md)（核心运行链路 Mermaid 图、双 Token 防越权基线、三端响应式细则与架构治理记录）
- **AI 研发协作规范**：[AGENTS.md](./AGENTS.md)
- **团队共享工作流 Skills**（[`.agents/skills/`](./.agents/skills/)）：
  - [add-demo-module](./.agents/skills/add-demo-module/SKILL.md)：新增零耦合技术 Demo 模块
  - [scaffold-page](./.agents/skills/scaffold-page/SKILL.md)：新建页面视图与路由注册
  - [add-api-service](./.agents/skills/add-api-service/SKILL.md)：新增业务 API 模块与成对类型
  - [add-pinia-store](./.agents/skills/add-pinia-store/SKILL.md)：新增 Pinia 3 Setup Store
  - [pre-pr-check](./.agents/skills/pre-pr-check/SKILL.md)：交付前全套质量与安全自检
