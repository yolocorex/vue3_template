/**
 * @module api/sse/types
 * @description 基于 Fetch 的 SSE（Server-Sent Events）流式通信类型契约、状态机枚举与依赖注入适配器接口。
 */

/** SSE 有限状态机连接状态 */
export type SSEConnectionState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

/** 支持的 HTTP 方法（Fetch SSE 突破原生 EventSource 仅支持 GET 的限制，支持 POST 携带 JSON 载荷） */
export type SSEHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * 解析后的单条 SSE 事件结构（遵循 WHATWG Event Stream 规范）。
 *
 * @template T - 业务载荷数据类型（`parseJson: true` 时为反序列化对象，否则为 `string`）
 */
export interface SSEEvent<T = string> {
  /** 事件类型名称（服务端未指定 `event:` 字段时按规范默认为 `'message'`） */
  event: string;
  /** 事件数据载荷（多行 `data:` 按规范以 `\n` 拼接） */
  data: T;
  /** 未经 JSON 反序列化的原始字符串载荷，便于调试或降级解析 */
  rawData: string;
  /** 服务端下发的事件 ID（用于断线重连时通过 `Last-Event-ID` 断点续传） */
  id?: string;
  /** 服务端通过 `retry:` 字段建议的重连基础延迟（毫秒） */
  retry?: number;
}

/**
 * SSE 底层与外部框架/UI 解耦的依赖注入适配器接口。
 *
 * 底层 `src/api/sse/` 不直接依赖 Pinia、Vue Router 或 Element Plus，
 * 统一在启动阶段通过 `configureSSE(adapters)` 注入，保证低耦合与可测试性。
 */
export interface SSEAdapters {
  /** 读取当前内存中的短效 Access Token */
  getAccessToken: () => string;
  /** 401 时触发单飞静默刷新并返回新的 Access Token */
  refreshAccessToken: () => Promise<string>;
  /** 刷新失败或认证彻底失效时的统一回调（清理登录态并跳转登录页） */
  onAuthExpired: (message: string) => void;
  /** 统一异常消息提示出口 */
  onErrorMessage: (message: string) => void;
}

/**
 * 发起一次 Fetch SSE 流式请求的配置选项。
 *
 * @template T - `onMessage` 接收的 `event.data` 业务数据类型，默认 `string`
 * @template R - 请求体（`body`）数据类型，默认 `unknown`
 */
export interface SSERequestOptions<T = string, R = unknown> {
  /** 接口路径（相对路径自动拼接 `config.AXIOS_BASE_URL`，也支持完整 `http(s)://` 地址） */
  url: string;
  /** 请求方法，默认 `'GET'`（当携带 `body` 且未显式指定时建议传 `'POST'`） */
  method?: SSEHttpMethod;
  /** URL 查询参数（自动跳过 `undefined` / `null` 字段） */
  params?: Record<string, string | number | boolean | null | undefined>;
  /** 请求体载荷（普通对象自动 JSON 序列化并设置 `Content-Type: application/json`，也可传原生 `BodyInit`） */
  body?: R;
  /** 额外自定义请求头 */
  headers?: Record<string, string>;
  /** 是否携带跨域凭据 Cookie（对应 `fetch` `credentials: 'include'`），默认 `'same-origin'` */
  withCredentials?: boolean;
  /** 收到 401 时是否跳过自动刷新，默认 `false` */
  skipAuthRefresh?: boolean;
  /** 是否静默错误，不触发全局 `onErrorMessage` 提示，默认 `false` */
  silentError?: boolean;
  /** 外部传入的取消信号（如组件卸载或路由切换控制器），会与内部控制器安全合并 */
  signal?: AbortSignal;
  /** 异常断线时是否自动指数退避重连，默认 `true`（服务端正常 EOF 或 4xx 不重连） */
  autoReconnect?: boolean;
  /** 异常断线最大连续重连次数，默认 `5` */
  maxRetries?: number;
  /** 指数退避初始重连延迟（毫秒），默认 `1000`（若服务端下发 `retry:` 字段则以服务端建议为准） */
  retryBaseDelay?: number;
  /** 指数退避最大重连延迟（毫秒），默认 `30000` */
  retryMaxDelay?: number;
  /** 流式读取空闲超时（毫秒），超过该时长未收到任何数据块或注释心跳则判定假死并重连；默认 `60000`，设为 `0` 关闭 */
  idleTimeout?: number;
  /** 初始断点续传 ID（重连时自动随 `Last-Event-ID` 请求头发送） */
  lastEventId?: string;
  /** 是否自动将 `event.data` 做 `JSON.parse`，默认 `false` */
  parseJson?: boolean;
  /** 流式连接成功建立（收到 2xx 响应头）时触发 */
  onOpen?: (response: Response) => void;
  /** 收到一条完整 SSE 事件时触发 */
  onMessage?: (event: SSEEvent<T>) => void;
  /** 发生非中止异常或单条消息 JSON 解析失败时触发 */
  onError?: (error: unknown) => void;
  /** 连接彻底终止（正常 EOF、主动关闭或超过重连上限）时触发 */
  onClose?: () => void;
  /** 细粒度有限状态机变化回调 */
  onStateChange?: (state: SSEConnectionState) => void;
}

/**
 * 已创建的 SSE 连接控制句柄。
 */
export interface SSEConnection {
  /** 主动关闭流并取消所有待执行的重连/空闲超时定时器 */
  close: () => void;
  /** 当前只读连接状态 */
  readonly state: SSEConnectionState;
  /** 最近一次收到的服务端事件 ID（可用于持久化断点续传） */
  readonly lastEventId: string | undefined;
  /** 整个流生命周期结束（正常 EOF、主动关闭或不可恢复错误）时落定的 Promise */
  readonly done: Promise<void>;
}
