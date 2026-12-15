/**
 * @module api/websocket/types
 * @description WebSocket 通信帧协议、连接状态机枚举与管理器配置选项定义。
 */

/** WebSocket 控制与业务消息动作类型 */
export type WSAction = 'AUTH' | 'SUBSCRIBE' | 'UNSUBSCRIBE' | 'PING' | 'PONG' | 'COMMENT' | 'CHAT';

/** WebSocket 有限状态机状态枚举 */
export type WSConnectionState = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

/**
 * 统一 WebSocket 通信帧结构。
 *
 * @template T - 业务载荷数据类型，默认 `unknown`
 */
export interface WSMessage<T = unknown> {
  /** 消息动作类型（控制帧如 AUTH/PING/PONG，业务帧如 COMMENT/CHAT） */
  action: WSAction;
  /** 订阅/投递目标频道（如 `article:123`、`chat:room1`） */
  channel?: string;
  /** 业务数据载荷 */
  payload?: T;
}

/**
 * WebSocketManager 初始化配置选项。
 */
export interface WebSocketManagerOptions {
  /** 连接就绪后通过首包 AUTH 帧发送的凭据（严禁拼接在 URL query 中） */
  authToken?: string;
  /** 心跳发送间隔（毫秒），默认 30000 */
  heartbeatInterval?: number;
  /** 发出 PING 后允许等待下行活跃帧的最大时长（毫秒），默认 10000；设为 0 关闭超时检测 */
  pongTimeout?: number;
  /** 断线自动重连最大尝试次数，默认 10 */
  maxReconnectAttempts?: number;
  /** 指数退避初始重连延迟（毫秒），默认 1000 */
  reconnectBaseDelay?: number;
  /** 指数退避最大重连延迟（毫秒），默认 30000 */
  reconnectMaxDelay?: number;
  /** 断线期间离线缓冲队列最大条数（FIFO 淘汰最旧消息防 OOM），默认 100 */
  maxQueueSize?: number;
  /** 兼容回调：连接布尔状态变化（open -> true，其余 -> false） */
  onStatusChange?: (connected: boolean) => void;
  /** 细粒度状态机变更回调 */
  onStateChange?: (state: WSConnectionState) => void;
  /** 内部非致命异常上报钩子（如消息 JSON 解析失败、单订阅者回调异常） */
  onError?: (error: unknown, context: string) => void;
}
