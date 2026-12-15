/**
 * @module api/sse
 * @description Fetch SSE 流式通信层统一门面出口。
 */

export {
  sse,
  createSSEConnection,
  configureSSE,
  closeAllSSEConnections,
  getActiveSSECount,
  buildSSEUrl
} from './client';
export { setupSSEClient } from './setup';
export { SSEParser } from './parser';
export { SSEError, isSSEError, isSSEAbortedError } from './error';
export type { SSEParserDispatch } from './parser';
export type { SSEErrorKind, SSEErrorOptions } from './error';
export type {
  SSEAdapters,
  SSEConnection,
  SSEConnectionState,
  SSEEvent,
  SSEHttpMethod,
  SSERequestOptions
} from './types';
