/**
 * @module api/websocket/subscription
 * @description 频道级发布订阅管理器：支持多订阅者引用计数、快照安全派发与单回调异常隔离。
 */

import type { WSMessage } from './types';

/**
 * 频道消息订阅回调函数类型。
 *
 * @template T - 业务载荷数据类型
 */
export type SubscriptionCallback<T> = (payload: T) => void;

/**
 * WebSocket 频道订阅管理器。
 *
 * 关键不变量：
 * 1. 同一频道首个订阅者加入时返回 `true`（驱动发送 `SUBSCRIBE`），最后一个退订时返回 `true`（驱动发送 `UNSUBSCRIBE`）；
 * 2. 派发时先拷贝当前回调集合再逐一 `try/catch` 执行，避免单个业务组件抛错或动态退订破坏同频道其他订阅者。
 */
export class SubscriptionManager {
  private readonly subscriptions = new Map<string, Set<SubscriptionCallback<unknown>>>();
  private readonly onError?: (error: unknown, context: string) => void;

  constructor(onError?: (error: unknown, context: string) => void) {
    this.onError = onError;
  }

  /**
   * 添加频道订阅回调。
   *
   * @template T - 载荷类型
   * @param channel - 频道标识
   * @param callback - 消息回调
   * @returns 若为该频道首个订阅者返回 `true`，否则返回 `false`
   */
  add<T>(channel: string, callback: SubscriptionCallback<T>): boolean {
    let callbacks = this.subscriptions.get(channel);
    if (!callbacks) {
      callbacks = new Set();
      this.subscriptions.set(channel, callbacks);
    }
    const wasEmpty = callbacks.size === 0;
    callbacks.add(callback as SubscriptionCallback<unknown>);
    return wasEmpty;
  }

  /**
   * 移除频道订阅回调。
   *
   * @template T - 载荷类型
   * @param channel - 频道标识
   * @param callback - 待移除的回调引用
   * @returns 若移除后该频道再无订阅者返回 `true`，否则返回 `false`
   */
  remove<T>(channel: string, callback: SubscriptionCallback<T>): boolean {
    const callbacks = this.subscriptions.get(channel);
    if (!callbacks) return false;

    callbacks.delete(callback as SubscriptionCallback<unknown>);
    if (callbacks.size === 0) {
      this.subscriptions.delete(channel);
      return true;
    }
    return false;
  }

  /**
   * 获取当前全部活跃订阅频道名称（供断线重连后自动恢复订阅）。
   *
   * @returns 活跃频道列表
   */
  getChannels(): string[] {
    return Array.from(this.subscriptions.keys());
  }

  /** 当前活跃订阅频道数量 */
  get channelCount(): number {
    return this.subscriptions.size;
  }

  /**
   * 按频道安全派发消息给所有订阅回调（单回调异常隔离）。
   *
   * @template T - 载荷类型
   * @param msg - 服务端推送的消息帧
   */
  dispatch<T>(msg: WSMessage<T>): void {
    if (!msg.channel) return;
    const callbacks = this.subscriptions.get(msg.channel);
    if (!callbacks || callbacks.size === 0) return;

    // 复制快照遍历，允许回调函数内部安全执行退订操作
    const snapshot = Array.from(callbacks);
    for (const cb of snapshot) {
      try {
        (cb as SubscriptionCallback<T>)(msg.payload as T);
      } catch (error) {
        this.onError?.(error, `subscription.dispatch(${msg.channel})`);
      }
    }
  }

  /** 清空全部订阅关系（彻底销毁实例时调用） */
  clear(): void {
    this.subscriptions.clear();
  }
}
