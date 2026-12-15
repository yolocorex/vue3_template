/**
 * @module api/websocket/singleton
 * @description 全局 WebSocket 单例连接管理器：负责按用户维度管控唯一连接生命周期，
 * 区分“账号切换（销毁重建）”与“同账号令牌刷新（平滑续期）”。
 */

import type { WSConnectionState, WebSocketManagerOptions } from './types';
import { WebSocketManager } from './manager';
import { config } from '@/config';

/** 获取单例时的可选扩展配置 */
export interface WebSocketSingletonOptions extends Omit<WebSocketManagerOptions, 'authToken'> {
  /** 覆盖默认服务端 WS 地址（默认读取 `config.WEBSOCKET_URL`） */
  url?: string;
}

/**
 * WebSocket 全局单例控制器（不反向依赖 Pinia，支持独立复用与单测）。
 */
export class WebSocketSingleton {
  private static instance: WebSocketManager | null = null;
  private static currentUserId: string | null = null;
  private static currentToken: string | null = null;

  /**
   * 获取或建立当前用户的唯一 WebSocket 实例。
   *
   * 生命周期策略：
   * - 未传入 `userId` 或 `token`：不建立连接，返回 `null`；
   * - `userId` 发生变化（切换账号）：销毁旧连接并新建实例；
   * - 同账号仅 `token` 刷新：原地调用 `updateAuthToken()` 平滑续期，避免中断实时推送。
   *
   * @param userId - 当前登录用户唯一标识
   * @param token - 当前短效内存 Access Token
   * @param optionsOrCallback - 可选配置对象，或兼容旧版的 `onStatusChange` 回调
   * @returns 活跃的 WebSocketManager 实例或 `null`
   */
  static getInstance(
    userId?: string,
    token?: string,
    optionsOrCallback?: WebSocketSingletonOptions | ((connected: boolean) => void)
  ): WebSocketManager | null {
    if (!userId || !token) return null;

    const options: WebSocketSingletonOptions =
      typeof optionsOrCallback === 'function'
        ? { onStatusChange: optionsOrCallback }
        : optionsOrCallback || {};

    // 切换不同用户账号时必须销毁旧连接，防止消息串号
    if (this.instance && this.currentUserId !== userId) {
      this.destroy();
    }

    // 同一用户仅令牌轮换时平滑补发 AUTH 帧；若实例已耗尽重试进入 closed 则重新激活连接
    if (this.instance && this.currentUserId === userId) {
      if (this.currentToken !== token) {
        this.currentToken = token;
        this.instance.updateAuthToken(token);
      }
      if (this.instance.connectionState === 'closed') {
        this.instance.connect();
      }
      return this.instance;
    }

    this.currentUserId = userId;
    this.currentToken = token;

    if (!this.instance) {
      const targetUrl = options.url || config.WEBSOCKET_URL;
      this.instance = new WebSocketManager(targetUrl, {
        ...options,
        authToken: token
      });
      this.instance.connect();
    }

    return this.instance;
  }

  /**
   * 若当前已存在活跃单例连接，平滑同步刷新后的短效 Access Token。
   *
   * @param newToken - 刷新后的新 Access Token
   */
  static updateToken(newToken: string): void {
    if (!this.instance || !newToken) return;
    this.currentToken = newToken;
    this.instance.updateAuthToken(newToken);
  }

  /** 获取当前连接状态（无实例时返回 `'idle'`） */
  static getState(): WSConnectionState {
    return this.instance?.connectionState ?? 'idle';
  }

  /**
   * 销毁全局 WebSocket 实例并清理用户绑定上下文（登出、401 失效或主动断开时调用）。
   */
  static destroy(): void {
    if (this.instance) {
      this.instance.close();
      this.instance = null;
    }
    this.currentUserId = null;
    this.currentToken = null;
  }
}
