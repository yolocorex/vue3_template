/**
 * @module api/websocket
 * @description WebSocket 通信层统一出口。
 */

export { WebSocketManager } from './manager';
export { WebSocketSingleton } from './singleton';
export { SubscriptionManager } from './subscription';
export { HeartbeatStrategy, RetryStrategy } from './strategies';
export type { WebSocketSingletonOptions } from './singleton';
export type { SubscriptionCallback } from './subscription';
export type { HeartbeatStrategyOptions, RetryStrategyOptions } from './strategies';
export type { WSAction, WSConnectionState, WSMessage, WebSocketManagerOptions } from './types';
