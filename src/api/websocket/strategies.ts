/**
 * @module api/websocket/strategies
 * @description WebSocket 心跳保活（含半开连接假死检测）与带随机抖动（Jitter）的指数退避重连策略。
 */

/** 心跳策略构造配置 */
export interface HeartbeatStrategyOptions {
  /** 发送 PING 帧的回调 */
  sendPing: () => void;
  /** 心跳超时（未收到服务端下行帧）触发的假死处理回调 */
  onTimeout?: () => void;
  /** 心跳发送间隔（毫秒），默认 30000 */
  interval?: number;
  /** 发出 PING 后等待服务端下行响应的超时时间（毫秒），默认 10000；<= 0 表示关闭检测 */
  pongTimeout?: number;
}

/**
 * WebSocket 心跳保活策略（支持半开连接假死检测）。
 *
 * 工作原理：
 * 1. 每隔 `interval` 毫秒调用 `sendPing()` 发送心跳帧，并启动 `pongTimeout` 计时器；
 * 2. 只要在超时前收到任意服务端下行帧（`PONG` 或业务消息），上层调用 `markAlive()` 即取消超时计时器；
 * 3. 若超过 `pongTimeout` 仍无响应，判定为 TCP 半开假死并触发 `onTimeout()` 主动断开重连。
 */
export class HeartbeatStrategy {
  private intervalTimer?: ReturnType<typeof setInterval>;
  private timeoutTimer?: ReturnType<typeof setTimeout>;
  private readonly interval: number;
  private readonly pongTimeout: number;
  private readonly sendPing: () => void;
  private readonly onTimeout?: () => void;

  constructor(options: HeartbeatStrategyOptions) {
    this.sendPing = options.sendPing;
    this.onTimeout = options.onTimeout;
    this.interval = options.interval ?? 30000;
    this.pongTimeout = options.pongTimeout ?? 10000;
  }

  /** 启动周期性心跳检测（先清理旧定时器防重复启动） */
  start(): void {
    this.stop();
    this.intervalTimer = setInterval(() => {
      this.sendPing();
      this.armPongTimeout();
    }, this.interval);
  }

  /**
   * 标记链路活跃：收到任意服务端下行消息时调用，取消当前待决的假死超时判定。
   */
  markAlive(): void {
    this.clearPongTimeout();
  }

  /** 停止心跳并释放所有定时器句柄 */
  stop(): void {
    if (this.intervalTimer !== undefined) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = undefined;
    }
    this.clearPongTimeout();
  }

  private armPongTimeout(): void {
    if (this.pongTimeout <= 0 || !this.onTimeout) return;
    this.clearPongTimeout();
    this.timeoutTimer = setTimeout(() => {
      this.timeoutTimer = undefined;
      this.onTimeout?.();
    }, this.pongTimeout);
  }

  private clearPongTimeout(): void {
    if (this.timeoutTimer !== undefined) {
      clearTimeout(this.timeoutTimer);
      this.timeoutTimer = undefined;
    }
  }
}

/** 重连退避策略构造配置 */
export interface RetryStrategyOptions {
  /** 初始退避延迟（毫秒），默认 1000 */
  baseDelay?: number;
  /** 单次退避延迟上限（毫秒），默认 30000 */
  maxDelay?: number;
  /** 最大连续重连次数，默认 10 */
  maxAttempt?: number;
  /** 随机抖动比例（0~0.5），默认 0.2（±20% 抖动，避免服务端重启时爆发惊群重连） */
  jitterRatio?: number;
}

/**
 * 带随机抖动（Jitter）的指数退避重连策略。
 *
 * 公式：`min(baseDelay * 2^attempt, maxDelay) * (1 + random(-jitter, +jitter))`
 */
export class RetryStrategy {
  private attempt = 0;
  private readonly baseDelay: number;
  private readonly maxDelay: number;
  private readonly maxAttempt: number;
  private readonly jitterRatio: number;

  constructor(options: RetryStrategyOptions = {}) {
    this.baseDelay = options.baseDelay ?? 1000;
    this.maxDelay = options.maxDelay ?? 30000;
    this.maxAttempt = options.maxAttempt ?? 10;
    this.jitterRatio = Math.min(0.5, Math.max(0, options.jitterRatio ?? 0.2));
  }

  /**
   * 计算下一次重连等待时间（毫秒）并递增尝试计数。
   *
   * @returns 延迟毫秒数；超过最大重连次数时返回 `-1` 表示终止重连
   */
  nextDelay(): number {
    if (this.attempt >= this.maxAttempt) return -1;

    const exponential = Math.min(this.baseDelay * Math.pow(2, this.attempt), this.maxDelay);
    this.attempt += 1;

    if (this.jitterRatio === 0) {
      return exponential;
    }

    // 引入 ±jitterRatio 随机抖动打散并发客户端的重连尖峰
    const jitterFactor = 1 + (Math.random() * 2 - 1) * this.jitterRatio;
    return Math.max(0, Math.round(exponential * jitterFactor));
  }

  /** 重连成功后重置退避计数 */
  reset(): void {
    this.attempt = 0;
  }

  /** 获取当前已累计的重连次数 */
  get attempts(): number {
    return this.attempt;
  }
}
