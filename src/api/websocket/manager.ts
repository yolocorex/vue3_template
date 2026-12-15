/**
 * @module api/websocket/manager
 * @description 企业级 WebSocket 连接管理器：内置有限状态机、防重入握手、首包 AUTH 帧鉴权、
 * 平滑令牌更新、心跳假死检测、Jitter 指数退避重连、有界离线队列与浏览器在线状态感知。
 */

import type { WSConnectionState, WSMessage, WebSocketManagerOptions } from './types';
import { SubscriptionManager } from './subscription';
import { HeartbeatStrategy, RetryStrategy } from './strategies';

/** 默认离线缓冲队列容量上限，防止长时间断网导致内存无限膨胀 */
const DEFAULT_MAX_QUEUE_SIZE = 100;

/**
 * WebSocket 核心连接管理器（零框架依赖，可脱离 Vue/Pinia 独立复用与单测）。
 */
export class WebSocketManager {
  private ws?: WebSocket;
  private readonly url: string;
  private authToken?: string;
  private state: WSConnectionState = 'idle';
  private manualClosed = false;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private messageQueue: string[] = [];
  private networkListenersBound = false;

  private readonly maxQueueSize: number;
  private readonly onStatusChange?: (connected: boolean) => void;
  private readonly onStateChange?: (state: WSConnectionState) => void;
  private readonly onError?: (error: unknown, context: string) => void;
  private readonly subs: SubscriptionManager;
  private readonly heartbeat: HeartbeatStrategy;
  private readonly retry: RetryStrategy;

  constructor(url: string, options: WebSocketManagerOptions = {}) {
    this.url = url;
    this.authToken = options.authToken;
    this.maxQueueSize = Math.max(1, options.maxQueueSize ?? DEFAULT_MAX_QUEUE_SIZE);
    this.onStatusChange = options.onStatusChange;
    this.onStateChange = options.onStateChange;
    this.onError = options.onError;

    this.subs = new SubscriptionManager(this.onError);
    this.retry = new RetryStrategy({
      baseDelay: options.reconnectBaseDelay,
      maxDelay: options.reconnectMaxDelay,
      maxAttempt: options.maxReconnectAttempts
    });
    this.heartbeat = new HeartbeatStrategy({
      interval: options.heartbeatInterval,
      pongTimeout: options.pongTimeout,
      sendPing: () => this.send({ action: 'PING' }),
      // 心跳超时判定为半开假死：主动关闭触发 onclose -> 指数退避重连
      onTimeout: () => {
        this.ws?.close();
      }
    });
  }

  /** 获取当前只读连接状态 */
  get connectionState(): WSConnectionState {
    return this.state;
  }

  /** 获取当前离线缓冲队列长度（便于观测与单测断言） */
  get queuedMessageCount(): number {
    return this.messageQueue.length;
  }

  /**
   * 建立 WebSocket 连接（具备防重入保护：若已处于 connecting / open 则直接跳过）。
   */
  connect(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)
    ) {
      return;
    }

    this.manualClosed = false;
    this.clearReconnectTimer();
    this.bindNetworkListeners();
    this.setState(this.state === 'reconnecting' ? 'reconnecting' : 'connecting');

    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.onopen = () => {
      // 防止已被新连接或主动 close 替换的过期 socket 回调污染当前状态
      if (this.ws !== ws || this.manualClosed) return;

      this.retry.reset();
      this.setState('open');

      // 首包 AUTH 帧鉴权：凭据不出现在 URL query 中，避免泄露至代理日志与浏览器历史
      if (this.authToken) {
        ws.send(JSON.stringify({ action: 'AUTH', payload: { token: this.authToken } }));
      }

      this.heartbeat.start();

      // 断线重连后自动恢复既有活跃频道订阅
      this.subs.getChannels().forEach((channel) => {
        ws.send(JSON.stringify({ action: 'SUBSCRIBE', channel }));
      });

      // 按序冲刷断线期间积压的业务消息队列
      this.flushMessageQueue(ws);
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;

      // 收到任意下行帧即证明链路存活，立即刷新心跳超时计时器
      this.heartbeat.markAlive();

      try {
        const msg = JSON.parse(String(event.data)) as WSMessage;
        if (msg.action === 'PONG') return;
        this.subs.dispatch(msg);
      } catch (error) {
        this.onError?.(error, 'ws.onmessage.parse');
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = undefined;
      this.heartbeat.stop();

      if (this.manualClosed) {
        this.setState('closed');
        return;
      }

      this.scheduleReconnect();
    };

    ws.onerror = (event) => {
      if (this.ws !== ws) return;
      this.onError?.(event, 'ws.onerror');
      ws.close();
    };
  }

  /**
   * 主动关闭连接并彻底回收所有资源（不会触发自动重连）。
   */
  close(): void {
    this.manualClosed = true;
    this.clearReconnectTimer();
    this.unbindNetworkListeners();
    this.heartbeat.stop();
    this.retry.reset();

    if (this.ws) {
      const current = this.ws;
      this.ws = undefined;
      current.onopen = null;
      current.onmessage = null;
      current.onerror = null;
      current.onclose = null;
      current.close();
    }

    this.messageQueue = [];
    this.subs.clear();
    this.setState('closed');
  }

  /**
   * 平滑更新鉴权令牌（配合 HTTP 401 单飞刷新使用，无需断开现有 TCP 长连接）。
   *
   * 若连接当前处于 `OPEN` 状态，立刻通过 `AUTH` 控制帧向服务端续期；
   * 若尚未就绪，则仅更新内部凭据供下次 `onopen` 首包使用。
   *
   * @param newToken - 刷新后的短效 Access Token
   */
  updateAuthToken(newToken: string): void {
    this.authToken = newToken;
    if (newToken && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'AUTH', payload: { token: newToken } }));
    }
  }

  /**
   * 发送协议消息帧。
   *
   * 离线排队规则：
   * - `PING` 心跳帧在非连接态下直接丢弃（避免重连瞬间集中发送无意义的过期心跳）；
   * - 业务帧进入有界 FIFO 队列，超出 `maxQueueSize` 时自动淘汰最旧条目防 OOM。
   *
   * @template T - 业务载荷类型
   * @param message - 待发送的协议帧
   */
  send<T>(message: WSMessage<T>): void {
    if (this.manualClosed) {
      return;
    }

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
      return;
    }

    if (message.action === 'PING') {
      return;
    }

    if (this.messageQueue.length >= this.maxQueueSize) {
      this.messageQueue.shift();
    }
    this.messageQueue.push(JSON.stringify(message));
  }

  /**
   * 订阅指定频道，返回对应的取消订阅清理函数。
   * 离线期间仅登记本地订阅表，待 `onopen` 统一重放，避免与离线队列双发重复或陈旧 `SUBSCRIBE` 帧。
   */
  subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
    const isFirstSubscriber = this.subs.add(channel, cb);
    if (isFirstSubscriber && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ action: 'SUBSCRIBE', channel }));
    }

    return () => {
      const isLastUnsubscribed = this.subs.remove(channel, cb);
      if (isLastUnsubscribed && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ action: 'UNSUBSCRIBE', channel }));
      }
    };
  }

  private flushMessageQueue(ws: WebSocket): void {
    if (this.messageQueue.length === 0) return;
    const pending = this.messageQueue;
    this.messageQueue = [];

    for (let i = 0; i < pending.length; i += 1) {
      const raw = pending[i];
      if (raw === undefined) continue;
      if (ws.readyState !== WebSocket.OPEN) {
        // 冲刷中途若链路再次断开，将剩余消息按原 FIFO 顺序完整放回队列头部
        this.messageQueue = pending.slice(i).concat(this.messageQueue);
        return;
      }
      try {
        ws.send(raw);
      } catch (err) {
        this.onError?.(err, 'ws.flushMessageQueue');
        this.messageQueue = pending.slice(i).concat(this.messageQueue);
        return;
      }
    }
  }

  private setState(nextState: WSConnectionState): void {
    if (this.state === nextState) return;
    this.state = nextState;
    this.onStateChange?.(nextState);
    this.onStatusChange?.(nextState === 'open');
  }

  private scheduleReconnect(): void {
    if (this.manualClosed || this.reconnectTimer !== undefined) return;

    // 浏览器明确处于离线状态时不白白消耗重连配额，待 online 事件触发后立即恢复
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setState('reconnecting');
      return;
    }

    const delay = this.retry.nextDelay();
    if (delay < 0) {
      this.setState('closed');
      return;
    }

    this.setState('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (!this.manualClosed) {
        this.connect();
      }
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
  }

  private readonly handleWindowOnline = (): void => {
    if (this.manualClosed) return;
    if (this.state !== 'open' && this.state !== 'connecting') {
      this.retry.reset();
      this.clearReconnectTimer();
      this.connect();
    } else if (this.state === 'open') {
      // 极端情况下若仍处于 open 态，重启心跳并立刻触发探活防止半开假死
      this.heartbeat.start();
    }
  };

  private readonly handleWindowOffline = (): void => {
    if (this.manualClosed) return;
    this.clearReconnectTimer();
    this.heartbeat.stop();

    // 主动关闭已断网的半开底层 Socket 并切换为 reconnecting，避免 online 恢复后陷入僵尸态
    if (this.ws) {
      const stale = this.ws;
      this.ws = undefined;
      stale.onopen = null;
      stale.onmessage = null;
      stale.onerror = null;
      stale.onclose = null;
      stale.close();
    }
    this.setState('reconnecting');
  };

  private bindNetworkListeners(): void {
    if (this.networkListenersBound || typeof window === 'undefined') return;
    this.networkListenersBound = true;
    window.addEventListener('online', this.handleWindowOnline);
    window.addEventListener('offline', this.handleWindowOffline);
  }

  private unbindNetworkListeners(): void {
    if (!this.networkListenersBound || typeof window === 'undefined') return;
    this.networkListenersBound = false;
    window.removeEventListener('online', this.handleWindowOnline);
    window.removeEventListener('offline', this.handleWindowOffline);
  }
}
