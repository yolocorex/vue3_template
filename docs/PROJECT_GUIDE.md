# Vue 3 + TypeScript + Vite 工程化模板架构手册

> 本文档面向团队研发成员与模板使用者，用于快速建立项目全局认知、查阅核心运行链路、遵循工程/安全/响应式规范，并追踪当前模板的已知待优化项。面向 AI 的精简执行规则请参阅根目录 `AGENTS.md`。

---

## 1. 项目定位与使用方式

本仓库定位为 **Vue 3 + TypeScript + Vite 企业级工程化模板**，沉淀了现代前端工程配置、网络与长连接封装、通用组合式函数、工具类、目录约定及技术应用 Demo，既可供日常查阅参考，也可直接作为新项目的初始化骨架。

**基于本模板初始化新项目时，建议按以下边界区分代码**：

- **可直接复用的基础设施**：`vite.config.ts`、`uno.config.ts`、`tsconfig.*.json`、`eslint.config.js`、`stylelint.config.js`、`commitlint.config.js`、`.prettierrc`、`.husky/`、`src/api/{http,sse,websocket}/`、`src/store/{loading,tabs,theme,websocket}.ts`、`src/composables/`、`src/layouts/`、`src/utils/`、`AGENTS.md`、`.agents/skills/`。
- **历史示例 / 业务占位代码（落地真实项目时按需替换）**：
  - `.env*` 中的默认接口前缀 `/api` 与代理地址；
  - `src/api/services/user/` 中的用户域接口示例；
  - `src/pages/Home`、`Login`、`Profile` 与 `src/store/user.ts` 中的最小化 Demo 实现。

---

## 2. 快速上手与跨平台环境

- **包管理器**：团队统一使用 **`npm`**（基于 `package-lock.json`），请勿混用 `pnpm` 或 `yarn`。
- **操作系统兼容**：日常开发需严格兼顾 **Windows 与 macOS**，新增 npm 脚本禁止依赖 Unix 专属工具（`lsof`、`xargs`、`kill`、`rm -rf` 等）。
- **推荐 IDE 扩展**（见 `.vscode/extensions.json`）：Volar (`Vue.volar`)、ESLint (`dbaeumer.vscode-eslint`)、Stylelint (`stylelint.vscode-stylelint`)、Prettier (`esbenp.prettier-vscode`)、EditorConfig (`editorconfig.editorconfig`)、UnoCSS (`antfu.unocss`)。

### 常用命令速查

| 命令 | 说明 | 跨平台 / 门禁说明 |
| --- | --- | --- |
| `npm install` | 安装依赖 | 遵循 `package-lock.json` |
| `npm run dev` / `dev:test` / `dev:pre` | 启动开发 / 测试 / 预发联调服务（端口 `3000`） | 跨平台兼容 Windows / macOS，分别以 `--mode dev/test/pre` 读取 `.env.dev/.env.test/.env.pre` |
| `npm run build:test` / `build:pre` / `build` | 测试 / 预发 / 生产全量门禁与构建 | 依次执行 `lint` → `type-check` → `lint:style` → `vite build`（分别 `--mode test/pre/pro`，统一输出至 `dist/`，可通过 `VITE_BUILD_SOURCEMAP` 按环境控制 Sourcemap） |
| `npm run preview` / `preview:test` / `preview:pre` | 本地预览构建产物 | 需先完成对应环境构建 |
| `npm run lint` / `npm run lint:fix` | ESLint 静态检查 / 自动修复 | 对应 `eslint.config.js` |
| `npm run type-check` | TypeScript 全量类型检查 | 同时校验 `tsconfig.app.json`（`vue-tsc`）与 `tsconfig.node.json` |
| `npm run lint:style` / `npm run lint:style:fix` | 样式规范检查 / 自动修复 | 对应 `stylelint.config.js`（兼容 SCSS `@apply`、`:deep`、`v-bind()`） |
| `npm run format` / `npm run format:check` | Prettier 格式化 / 只读格式检查 | 对应 `.prettierrc`（CI 校验用 `format:check`） |
| `npm run check` | 一键全量静态门禁 | 依次执行 `lint` → `type-check` → `lint:style` → `format:check` |

---

## 3. 技术栈与版本特征

依据 `package.json`、`vite.config.ts` 与 `uno.config.ts`：

| 类别 | 技术选型与版本 | 关键特性 |
| --- | --- | --- |
| **前端框架** | `vue ^3.5.32`、`@vitejs/plugin-vue-jsx ^5.1.5` | `<script setup lang="ts">` + `defineOptions`；同时支持 Vue JSX/TSX |
| **路由系统** | `vue-router ^5.0.6` | `createWebHistory()` HTML5 路由，全局前置/后置守卫 |
| **状态管理** | `pinia ^3.0.4` | 全部使用 Setup Store（函数式定义） |
| **UI 与样式** | `element-plus ^2.13.7`、`unocss ^66.6.8`、`sass ^1.99.0`、`normalize.css ^8.0.1` | Element Plus 按需引入组件与样式；UnoCSS 支持原子类、属性化（Attributify）与 `@apply` 指令 |
| **网络通信** | `axios ^1.16.0` + 原生 `WebSocket` | 具备缓存/304 协商缓存、重复请求取消、切页自动取消、全局 Loading 及 WS 心跳重连订阅体系 |
| **构建与编译** | `vite ^8.0.10`、`typescript ~6.0.2`、`vue-tsc ^3.2.7`、`terser ^5.47.1` | 生产环境使用 Terser 移除 `debugger`、`console.log`、`console.info`；按 `src/pages/*` 自动分包 |
| **工程规范** | `eslint ^9.39.4`、`stylelint ^17.11.0`、`prettier ^3.8.3`、`husky ^9.1.7`、`lint-staged ^17.0.4`、`@commitlint/cli ^21.0.0` | ESLint Flat Config、Stylelint SCSS/Vue 校验、Conventional Commits 提交规范 |
| **按需预留插件** | `@sentry/vite-plugin`、`rollup-plugin-visualizer`、`vite-plugin-compression`、`rollup-plugin-external-globals` | 已安装并在 `vite.config.ts` 中注释预留，按业务需求开启 |

### 版本组合注意点

1. **前沿主版本生态**：`vite@8`、`typescript@6`、`vue-router@5`、`pinia@3`、`stylelint@17` 均为最新大版本，开启注释中的历史插件（如 `vite-plugin-compression@0.5.1`）前务必本地验证 `vite build` 兼容性。
2. **三插件协作自动导入**：`unplugin-auto-import`（API）、`unplugin-vue-components`（组件与指令）和 `unplugin-element-plus`（按需 CSS）共同工作。首次使用新的 Element Plus API（如 `ElMessageBox`）后，需运行一次 Vite 刷新声明文件（`src/types/auto-imports.d.ts` 与 `.eslintrc-auto-import.json`），切勿手改。
3. **严格 TypeScript 模式**：`tsconfig.app.json` 开启了 `strict`、`noUncheckedIndexedAccess` 与 `verbatimModuleSyntax`，纯类型必须使用 `import type`，数组/对象下标访问必须显式处理 `undefined`。

---

## 4. 目录地图与模块边界

```text
vue3_template_dev/
├── .agents/skills/                  # AI 高频工作流 Skill（团队共享）
├── .husky/                          # Git 钩子（pre-commit -> lint-staged；commit-msg -> commitlint；pre-push -> type-check）
├── .vscode/                         # 团队统一编辑器推荐插件（extensions.json）与配置（settings.json）
├── build/plugins/                   # 构建期/开发期自定义 Vite 插件（mockAuthPlugin.ts）
├── docs/PROJECT_GUIDE.md            # 本文档（面向人的架构手册）
├── AGENTS.md                        # 面向 AI 的高信噪比协作规范
├── public/                          # 原样拷贝的静态资源（favicon.svg）
├── index.html                       # SPA 入口页
├── vite.config.ts                   # 构建、代理、分包与插件总配置
├── uno.config.ts                    # UnoCSS 预设与指令配置
├── tsconfig.{json,app.json,node.json} # TypeScript 分层配置
├── eslint.config.js                 # ESLint 9 Flat Config
├── stylelint.config.js              # Stylelint 17 配置
├── commitlint.config.js             # Commitlint ESM 规则
├── .env / .env.{dev,test,pre,pro}   # 四套多环境变量配置
├── .nvmrc / .gitattributes / .prettierrc / .prettierignore / .editorconfig
├── .eslintrc-auto-import.json       # [自动生成] ESLint 全局符号表
└── src/
    ├── main.ts                      # 应用启动与插件注册入口
    ├── App.vue                      # 极简根组件（仅挂载全站 Loading、切页取消请求与 router-view）
    ├── types/                       # 全局类型声明集中目录
    │   ├── env.d.ts                 # ImportMetaEnv 环境变量类型声明
    │   ├── router.d.ts              # Vue Router RouteMeta 扩展声明
    │   ├── auto-imports.d.ts        # [自动生成] API 自动导入 TS 声明
    │   └── components.d.ts          # [自动生成] 组件/指令自动导入 TS 声明
    ├── config/index.ts              # 统一运行时配置（读取 import.meta.env.*）
    ├── router/index.ts              # 多布局嵌套路由表与异步会话恢复守卫
    ├── layouts/                     # 布局层（DefaultLayout 多页签+可拖拽侧边栏+固定面包屑工作台 / BlankLayout 纯净居中）
    ├── demos/                       # 零耦合技术 Demo 模块（types / registry + auth/http/sse/websocket/ui/webgl/bigscreen，严禁跨模块互引）
    ├── components/                  # 通用组件（Common/PageCard 及 Layout/{SidebarMenu,BreadcrumbNav,TabsBar,TabContextMenu,ThemeToggle}）
    ├── composables/                 # Vue 组合式函数（useAutoCancelRequests、useLocalLoading、useSSE、useTheme、useRouteProgress 及 index.ts）
    ├── store/                       # Pinia 状态层（index / user / loading / websocket / tabs / theme）
    ├── api/                         # 纯网络与实时通信层（index / http / sse / services / websocket）
    ├── assets/styles/               # 全局 SCSS 变量（variables.scss）、:root CSS 变量（index.scss）与明暗主题变量（themes.scss）
    ├── pages/                       # 页面级视图（按目录名自动拆分为 page-<name> chunk）
    └── utils/index.ts               # 通用工具类（debounce、downloadFile、isSafeRedirect、escapeHtml）
```

---

## 5. 核心运行链路走读

### 5.1 应用启动与插件注册链路

入口从 `index.html` 加载 `src/main.ts`，完成全局样式引入、`createApp(App)`、插件注册与挂载，再由 `src/App.vue` 激活全站级能力：

```mermaid
flowchart LR
    A["index.html (#app + 防 FOUC 主题初始化)"] --> B["src/main.ts"]
    B --> C["导入全局样式 (normalize.css -> uno.css -> index.scss)"]
    C --> D["createApp(App)"]
    D --> E["app.use(pinia) -> setupHttpClient() / setupSSEClient() -> app.use(router)"]
    E --> F["app.mount('#app')"]
    F --> G["App.vue setup()"]
    G --> H["useAutoCancelRequests() & useTheme().initTheme()"]
    G --> I["useLoadingStore() 驱动 v-loading.fullscreen.lock"]
```

> 启动顺序规范：`src/main.ts` 严格保证 **先 `normalize.css` 后 `uno.css` 再 `index.scss`**，以及 **先 `app.use(pinia)` 完成网络客户端一次性装配，再 `app.use(router)`**，确保首个路由守卫即可安全访问 Pinia Store 与鉴权适配器。

### 5.2 路由流转与守卫/布局机制

路由配置位于 `src/router/index.ts`，采用 `createWebHistory()`，搭配 `DefaultLayout`（固定顶栏/面包屑/可拖拽独立滚动侧边栏/多页签栏 + `KeepAlive`）与 `BlankLayout`（登录页/404 纯净布局）：

```mermaid
flowchart TD
    Nav["触发路由跳转"] --> Guard["router.beforeEach(to, from)"]
    Guard --> Restore{"需鉴权或访问 /login 且尚未初始化会话?"}
    Restore -- "是" --> SilentRefresh["userStore.restoreSession() 静默换取内存 Access Token"]
    Restore -- "否" --> Auth{"to.meta.requiresAuth && !userStore.isAuthenticated ?"}
    SilentRefresh --> Auth
    Auth -- "是" --> ToLogin["重定向至 /login?redirect=... (安全同源校验)"]
    Auth -- "否" --> Pass["放行导航"]
    Pass --> Watch["App.vue watch(route.fullPath)"]
    Watch --> Cancel["cancelRequest.cancelPendingRequests()"]
    Pass --> View["Layout + KeepAlive router-view 渲染页面组件"]
    View --> After["router.afterEach (更新标题 & 路由进度条)"]
```

- **多页签工作台与零耦合技术 Demo 基座**：
  - `src/demos/<tech>/` 下每个技术目录仅通过 `meta.ts` 自描述菜单分组与页面路由，由 `src/demos/registry.ts` 经 `import.meta.glob` 自动装配到侧边栏菜单、首页总览卡片与 Vue Router，且 Vite 按 `demo-<tech>` 自动分包（`webgl` / `bigscreen` 重型引擎进一步异步拆包为 `demo-webgl-engine` 与 `demo-bigscreen-echarts`）；**严禁跨 Demo 目录互相引用**，删除目录即完整卸载该技术示例。
  - `src/store/tabs.ts` 与 `src/components/Layout/{SidebarMenu,BreadcrumbNav,TabsBar,TabContextMenu,ThemeToggle}.vue` 组成企业级多页签工作台：支持首页 `affix` 固定、`sessionStorage` 非敏感页签安全恢复（鉴权页不落盘、登出自动关闭受保护页签）、可拖拽侧边栏宽度、面包屑联动、拖拽重排、悬浮关闭及右键 6 项操作（局部无刷刷新、关闭当前/其他/左侧/右侧/全部），通过 `<KeepAlive :include="cachedViews">` 实现切页保留状态、关页释放内存。
- **写法约定**：新增路由组件懒加载必须写成 `component: () => import('@/pages/Xxx/index.vue')`，**严禁**包裹 `defineAsyncComponent(...)`。

### 5.3 HTTP 请求封装、拦截器与类型定义规范

HTTP 模块由 `src/api/http/` 下高度解耦的子模块组成（单向无环 + 适配器依赖注入）：

- `index.ts`：对外门面（Facade），统一导出 `http.{get,post,put,delete,patch}`、`setupHttpClient`、`configureHttp`、`cacheRequest`、`cancelRequest`、`refreshAccessToken` 与 `HttpError`。
- `client.ts` & `setup.ts`：`client.ts` 创建 `httpInstance` 并仅通过 `HttpAdapters` 接口与外部交互（不反向依赖 Pinia/Router/Element Plus）；应用在 `src/main.ts` 调用 `setupHttpClient()` 完成一次性装配（含令牌刷新后自动平滑同步活跃 WebSocket 凭据）。
- `refresh.ts`：独立于 `httpInstance` 的刷新客户端（`withCredentials: true`），通过单飞锁 `refreshAccessToken()` 调用 `POST /auth/refresh` 静默换取新内存 `accessToken`，避免拦截器死循环与并发重复刷新。
- `request.ts` & `error.ts`：统一编排缓存解析、内外 `AbortSignal` 合并、同页防重与切页取消、可选瞬时故障指数退避重试（`retry`）、304 协商缓存回退、`blob` 错误体解包及业务码判断，统一抛出结构化 `HttpError`（`canceled` / `network` / `http` / `business` / `auth`）。
- `cache.ts` & `cacheRules.ts`：规则预编译（静态 $O(1)$ Map + 预编译动态正则）、带容量上限的 LRU 内存缓存、命名空间前缀隔离的 Storage 缓存及 `clearAll()`（登出/切号自动清空防串号）。
- `cancel.ts` & `src/composables/useAutoCancelRequests.ts`：基于 `stableSerialize` 确定性序列化（兼容键乱序与 `FormData`/二进制体防误取消）实现同页防重取消与路由切换批量取消。
- `types.ts`：定义 `HttpAdapters`、`Service`、`CommonResponse<T>`、`MyAxiosRequestConfig`、`CustomizeOpt` 与 `CacheOptions`。

```mermaid
flowchart TD
    Biz["业务调用 http.get/post/..."] --> Cfg["request.ts: 组装配置 (ignoreLoading 默认 true) + 生成 cKey"]
    Cfg --> Cache{"cacheRequest.resolveCache 命中本地未过期缓存?"}
    Cache -- "命中" --> Hit["直接返回缓存 Promise"]
    Cache -- "未命中/协商过期附带验证头" --> Cancel["注册同页防重取消 & 切页取消"]
    Cancel --> ReqInt["请求拦截器: !ignoreLoading 启动全局 Loading; 附带 Authorization Bearer"]
    ReqInt --> Send["Axios 发送网络请求"]

    Send -- "网络/HTTP异常/取消" --> ErrInt["响应错误拦截器: 关闭已开启的 Loading"]
    ErrInt --> IsCancel{"axios.isCancel?"}
    IsCancel -- "是" --> Silent["静默 reject(HttpError canceled)"]
    IsCancel -- "否" --> Is401{"status === 401?"}
    Is401 -- "是 (单飞刷新)" --> Refresh401["refreshAccessToken() -> 成功则自动重放原请求; 失败则 3s 防抖 clearAuth + 跳转 /login"]
    Is401 -- "否" --> ToastErr["非静默时 ElMessage.error 提示并 reject HttpError"]

    Send -- "HTTP成功" --> ResInt["响应拦截器: 关闭已开启的 Loading; 若含 x-access-token 则更新内存 token"]
    ResInt --> CheckOpt{"304 / fullResponseData / !handleBusinessCode / blob?"}
    CheckOpt -- "特殊直通" --> Special["按配置返回缓存(缓存被逐出则回源重拉)、原响应或 Blob(错误 JSON 自动解包)"]
    CheckOpt -- "常规 JSON" --> BizCode{"data.code === '200'?"}
    BizCode -- "是" --> SaveCache["applyLocalCache 写缓存 -> 返回 CommonResponse"]
    BizCode -- "否" --> BizErr["非静默时 ElMessage.error(data.message) -> reject HttpError"]
    SaveCache --> Clean["finally: 移除切页取消队列"]
    BizErr --> Clean
```

**业务接口编写范式**（参考 `src/api/services/user/`）：

1. 在 `src/api/services/<domain>/types.ts` 中成对定义 `Request` / `Response` 结构；
2. 在 `src/api/services/<domain>/index.ts` 中通过 `http.<method><ResType, ReqType>({ url, params, config, customizeOpt })` 声明接口；
3. 在 `src/api/index.ts` 中聚合导出 `<domain>Api`。

### 5.4 WebSocket 五层解耦架构

`src/api/websocket/` 与 `src/store/websocket.ts` 组成了零框架依赖、高可用的实时通信能力：

1. **协议与状态层**（`types.ts`）：定义 `WSMessage<T>`（含 `AUTH`/`PING`/`PONG`/`SUBSCRIBE`/`UNSUBSCRIBE`）与有限状态机 `WSConnectionState`（`idle` / `connecting` / `open` / `reconnecting` / `closed`）。
2. **策略层**（`strategies.ts`）：`HeartbeatStrategy`（默认 30s 发 `PING` + 10s `pongTimeout` 半开假死检测，收到任意下行帧调用 `markAlive()` 保活）与 `RetryStrategy`（指数退避 1s~30s 最多 10 次，内置 `±20%` 随机 Jitter 防惊群效应）。
3. **订阅层**（`subscription.ts`）：按 `channel` 维护回调集合，支持引用计数、快照安全遍历与单回调 `try/catch` 异常隔离。
4. **连接管理层**（`manager.ts`）：维护防重入握手、首包 `AUTH` 帧鉴权、`updateAuthToken()` 平滑续期、`PING` 不入队的有界 FIFO 离线队列（默认上限 100 条）、浏览器 `online`/`offline` 网络感知及重连自动恢复订阅。
5. **单例与状态层**（`singleton.ts` + `src/store/websocket.ts`）：按 `userId` 管控唯一连接（切换账号销毁重建、同账号仅刷新令牌平滑续期）；Pinia 层通过 `shallowRef` 托管实例并同步真实状态机。

### 5.5 Fetch SSE 流式通信架构（`src/api/sse/` + `src/composables/useSSE.ts`）

针对 AI 流式输出、实时日志与单向事件推送场景，内置基于原生 `fetch` + `ReadableStream` 的企业级 SSE 封装（突破原生 `EventSource` 仅支持 `GET` 与不可自定义 `Authorization` 请求头的限制）：

- **协议与错误层**（`types.ts`、`error.ts`）：定义 `SSEEvent<T>`、`SSEConnectionState`、`SSEAdapters` 与结构化 `SSEError`（`aborted` / `network` / `http` / `auth` / `timeout` / `parse` / `protocol`）。
- **WHATWG 流式解析器**（`parser.ts`）：基于 `TextDecoder({ stream: true })` 增量解析跨分片多字节 UTF-8 字符、`\r\n`/`\r`/`\n` 跨包边界、多行 `data:` 拼接、`:comment` 心跳忽略、`id:` 与 `retry:` 协议字段。
- **核心客户端与装配层**（`client.ts`、`setup.ts`、`index.ts`）：通过 `setupSSEClient()` 注入内存 `accessToken` 与复用 HTTP 的单飞 `refreshAccessToken()`，实现 401 透明续期重连、`Last-Event-ID` 断点续传、`idleTimeout` 空闲假死检测、`±20%` Jitter 指数退避、浏览器 `online`/`offline` 感知，以及登出时 `closeAllSSEConnections()` 全局中止。
- **Vue 组合层**（`src/composables/useSSE.ts`）：提供响应式 `state` / `isStreaming` / `lastEventId` / `error` 与 `start()` / `stop()`，并在组件 `onScopeDispose` 时自动关闭连接防内存泄漏。

### 5.6 样式体系、明暗主题与 Auto-Import 机制

- **样式与主题体系**：`normalize.css`（重置）+ `UnoCSS`（原子类、Attributify、`@apply`）+ `src/assets/styles/`（`variables.scss` 全局 SCSS 变量、`themes.scss` 明暗双主题语义 CSS 变量表、`index.scss` 全局基础样式与 View Transitions 动画样式）+ `Element Plus` 按需样式 + SFC `<style lang="scss" scoped>`。
- **明暗主题切换**：通过 `src/store/theme.ts`、`src/composables/useTheme.ts` 与 `ThemeToggle.vue` 实现基于 View Transitions API 的 1000ms 圆形扩散切换动画，并在不支持或开启 `prefers-reduced-motion` 时平滑降级；`index.html` 内置首屏防 FOUC 同步初始化脚本（若启用严格 CSP 需配置对应 hash/nonce）。
- **Auto-Import**：
  - `unplugin-auto-import` 自动导入 `vue`、`vue-router`、`pinia` 与 Element Plus API，并生成 `src/types/auto-imports.d.ts` 和 `.eslintrc-auto-import.json`；
  - `unplugin-vue-components` 自动注册 Element Plus 组件/指令（如 `v-loading`）及 `src/components` 下的本地组件（开启 `directoryAsNamespace` 和 `collapseSamePrefixes`），并生成 `src/types/components.d.ts`。

---

## 6. 核心设计规范：安全鉴权与多端响应式

### 6.1 后端接口契约与安全防越权基线（大厂成熟实践）

本模板面向中大型业务落地，鉴权与接口交互必须遵循“**前端体验引导 + 后端零信任兜底**”原则：

1. **严防水平/垂直越权（IDOR / 权限绕过）**
   - 前端路由 `meta.requiresAuth`、菜单显隐与按钮权限仅用于优化用户体验，**绝不能替代后端鉴权**。
   - 所有受保护接口由后端根据服务端解析出的登录主体校验权限与资源归属；前端不得在请求体/参数中自行拼接 `role`、`isAdmin`、他人 `userId` 等敏感鉴权字段来决定操作权限。
2. **Token 生命周期与无感刷新方案（已内置落地）**
   - 采用 **双 Token 方案**：短效 `Access Token` 仅存前端内存 `useUserStore().accessToken`（绝不写入 `localStorage`/`sessionStorage`，通过 `Authorization: Bearer` 传递防 CSRF）+ 长效 `Refresh Token` 由后端通过 `HttpOnly; Secure; SameSite=Lax; Path=/api/auth` Cookie 下发（JS 零接触，防 XSS 窃取离线凭据）。
   - **完整闭环**：页面刷新/新开标签页由异步路由守卫调用 `restoreSession()` 静默换取内存 `accessToken`；并发业务请求 `401` 由 `src/api/http/refresh.ts` 单飞锁仅发一次 `POST /auth/refresh` 并自动重放所有失败请求；`401` 刷新失败或主动 `POST /auth/logout` 登出时原子化执行 `clearAuth({ broadcast: true })`（清内存态 → 取消 pending 请求 → 断开 WebSocket → `BroadcastChannel` 通知同源其他标签页同步登出 → SPA 跳 `/login` 并做安全 `redirect` 校验）。
   - **本地开箱演示**：`.env.dev` 默认开启 `VITE_ENABLE_AUTH_MOCK=true`，由 `build/plugins/mockAuthPlugin.ts`（`apply: 'serve'`，不进入生产包）在本地真实模拟 `HttpOnly` Refresh Cookie 下发、Refresh Token Rotation 防重放与并发 401 续期；对接真实后端时设为 `false` 即可无缝切换代理。
3. **凭据传输与常见 Web 漏洞防护**
   - **禁止明文泄露凭据**：新接入的 WebSocket 鉴权应优先使用 Cookie 握手、`Sec-WebSocket-Protocol` 或短时一次性 Ticket，避免将长期 Token 放在 URL query（容易滞留在代理日志与浏览器历史中）。
   - **XSS 防护**：禁止直接使用未清洗的 `v-html`；富文本必须经 DOMPurify 等白名单库消毒后再渲染。
   - **CSRF 防护**：采用 Cookie 鉴权时须配合 `SameSite` 属性及后端 CSRF Token 校验。
   - **日志与代码安全**：严禁在前端代码中硬编码密钥、AK/SK 或测试后门；生产环境不得在控制台输出 Token 或用户敏感信息。

### 6.2 主流浏览器兼容与多端响应式设计规范

项目面向 **PC 大屏、平板（iPad）与手机移动端**，需兼容主流现代浏览器（Chrome / Edge / Safari / Firefox）：

1. **统一响应式断点体系**（对齐 UnoCSS / Tailwind 语义与主流设备）：
   - **移动端（Mobile）**：`< 768px`（默认基准 / `sm:` `>= 640px`）
   - **平板 / iPad（Tablet）**：`768px ~ 1199px`（`md:` `>= 768px` / `lg:` `>= 1024px`）
   - **PC 桌面大屏（Desktop）**：`>= 1200px`（`xl:` `>= 1280px` / `2xl:` `>= 1536px`）
2. **布局与组件规范**：
   - **禁止写死超宽像素**：卡片、弹窗、表单容器须采用 `width: 100%; max-width: <N>px;` 配合弹性内边距，严禁类似 `width: 500px` 在小屏下触发横向滚动条。
   - **多端交互与安全区域**：移动端主操作按钮点击热区不小于 `44px × 44px`；底部固定栏或全屏容器考虑 `env(safe-area-inset-bottom)` 适配刘海/手势条；表格与导航栏在小屏需支持横向滚动、抽屉折叠或卡片化降级。
   - **浏览器特性兼容**：构建目标为 `es2020`（见 `tsconfig.app.json`），使用较新 CSS 特性（如 `:has()`、`dvh`、`backdrop-filter`）时需提供合理回退（如 `min-height: 100vh; min-height: 100dvh;`）。

---

## 7. 工程化规范、质量门禁与 AI 协作

### 7.1 代码与样式核心规则

- **TypeScript**：`strict: true`、`noUncheckedIndexedAccess: true`、`verbatimModuleSyntax: true`、`allowJs: false`、`noUnusedLocals/Parameters: true`。
- **ESLint + Prettier**：采用 `eslint-plugin-vue` `flat/strongly-recommended`，强制 `<script setup lang="ts">`、SFC 块顺序（`script` → `template` → `style`）、类型化 `defineProps`/`defineEmits`、`vue/no-v-html` 防 XSS、`@typescript-eslint/consistent-type-imports`、`eqeqeq` 与无 `any`；格式遵循 2 空格、LF、单引号、保留分号、行宽 100、`trailingComma: "none"`、`arrowParens: "always"`。
- **Stylelint**：禁止 ID 选择器（`selector-max-id: 0`）、限制最大嵌套深度 4 层、放行 Vue `:deep`/`:global`/`:slotted` 与 `v-bind()`、类名小驼峰或 kebab-case、严格块内顺序与逻辑属性排序。
- **Git 提交与多端协同门禁**：
  - `.husky/pre-commit`：通过 `lint-staged` 增量校验与格式化 `src/`、`build/` 及根目录配置文件；
  - `.husky/commit-msg`：调用 `commitlint` 强制校验 Conventional Commits（支持中英混排标题，上限 100 字符）；团队可运行 `git config commit.template .gitmessage` 启用标准提交模板；
  - `.husky/pre-push`：推送前自动执行 `npm run type-check`，阻止 TS 类型报错流入远端分支；
  - **推荐分支命名**：`main`（生产）、`pre`（预发）、`test`（测试）、`feat/<name>`（新功能）、`fix/<name>`（缺陷修复）、`hotfix/<name>`（线上紧急修复）、`refactor/<name>`（重构）。

### 7.2 团队与 AI 协作边界

- **Git 提交权归属**：`AGENTS.md`、`docs/PROJECT_GUIDE.md` 与 `.agents/skills/` 均纳入 Git 共享；**所有 `git commit` 与 `git push` 操作仅由开发者本人执行，AI 严禁直接提交或推送代码**。
- **改后强制验证清单**：任何代码改动完成后，需通过 `npm run check`（等价于依次通过 `npm run lint`、`npm run type-check`、`npm run lint:style`、`npm run format:check`）。
- **高频工作流 Skills**：团队已在 `.agents/skills/` 沉淀 `add-demo-module`、`scaffold-page`、`add-api-service`、`add-pinia-store`、`pre-pr-check` 五个标准作业程序，AI 执行对应任务时会自动按规范落地。

---

## 8. 架构治理与已修复项追踪

以下前期排查出的 P0 / P1 / P2 技术债已完成修复治理，保留记录以便后续参考与回归：

- [x] **P0-1 跨平台 `dev` 脚本**：`package.json` 已改为跨平台 `vite`，移除 Unix 专属 `lsof`/`xargs`/`kill`。
- [x] **P0-2 全量门禁与精准 `lint-staged`**：新增 `type-check`、`lint:style`、`lint:style:fix` 并接入 `npm run build`；`lint-staged` 改为仅针对暂存文件串行校验，消除并发竞争。
- [x] **P0-3 Stylelint 与 Prettier 冲突**：`stylelint.config.js` 的 `scss/at-rule-no-unknown` 已放行 `@apply` 等指令，移除与 `stylelint-config-recess-order` 重叠的部分手写排序；`.prettierignore` 已删除误写的 `.scss`。
- [x] **P1-4 启动与样式顺序**：`src/main.ts` 已调整为先 `normalize.css` 后 `uno.css`，先 `app.use(pinia)` 后 `app.use(router)`。
- [x] **P1-5 路由标准懒加载与 404**：移除 `defineAsyncComponent`，补充 `RouteMeta` 类型、防开放重定向校验、动态 `document.title` 与 `src/pages/NotFound/index.vue`。
- [x] **P1-6 鉴权单一可信源与 401 原子清理**：打通 `useUserStore` 与 `http/index.ts` 的 Token 状态，401/登出统一调用 `clearAuth()` 清理状态、取消请求、断开 WebSocket 并 SPA 跳转 `/login`。
- [x] **P1-7 HTTP 取消控制防泄漏**：`cancel.ts` 使用自增请求 ID 消除同毫秒碰撞，请求结束与切页时同步清理 `currentRouteRequests`。
- [x] **P1-8 HTTP 304 协商缓存与容错**：启用协商缓存时放行 `304` 并刷新过期时间与校验头；`cache.ts` 增加 `try/catch` 容错并移除多余正则 `/g` 标志。
- [x] **P1-9 WebSocket 健壮性与安全加固**：主动 `close()` 通过 `manualClosed` 阻止误重连并清理定时器；断线重连后自动恢复订阅；`useWebSocketStore` 改用 `shallowRef` 并同步真实 `onopen`/`onclose` 状态；鉴权改为首包 `AUTH` 帧而非 URL `?token=`。
- [x] **P1-10 工具类与多端响应式**：修复 `Utils.debounce` 的 `this` 绑定（新增 `.cancel()`）与 `downloadFile` 释放 `ObjectURL`；全部页面与顶栏完成 PC/iPad/移动端响应式改造。
- [x] **P2-11/12/13 清理与多环境体系**：删除根目录冗余 `auto-imports.d.ts`/`components.d.ts`；新增 `.env`、`.env.dev`、`.env.test`、`.env.pre`、`.env.pro` 与 `src/types/env.d.ts`；`vite.config.ts` 与 `src/config/index.ts` 接入环境变量（代理目标改用服务端专属 `DEV_PROXY_TARGET`）；清理调试 `console.log` 并修正 `updatePassword` 拼写。
- [x] **P2-14 全量代码审计与边界加固**：完成认证会话代际隔离（`authEpoch`）、同源 `Authorization` 守卫、开放重定向集中校验、SSE/WS 断网与流式解析边界、WebGL/ECharts KeepAlive 生命周期与死锁修复、Windows 路径分包兼容及全套 LF/Lint 规范收敛。

> 后续按业务需要可继续演进：引入 Vitest 单元测试框架与 Playwright 端到端回归测试套件。
