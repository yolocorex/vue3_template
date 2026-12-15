/**
 * @module api/sse/parser
 * @description 符合 WHATWG Event Stream 规范的高性能流式 SSE 解析器。
 *
 * 核心工程保障：
 * 1. 使用 `TextDecoder('utf-8')` 配合 `{ stream: true }`，重连时重建解码器杜绝跨连接残余字节污染；
 * 2. 增量行扫描 + 单行/单条事件缓冲上限保护，时间复杂度 O(n) 且防恶意无换行流触发 OOM；
 * 3. 兼容 `\r\n`、`\n`、`\r` 跨分片边界，BOM 仅在流首剔除一次；
 * 4. `retry:` 立即回调生效（兼容无 `data:` 的纯控制帧），EOF 时按规范丢弃未以空行终止的半截事件。
 */

import type { SSEEvent } from './types';
import { SSEError } from './error';

/** ASCII 非负整数校验（WHATWG 规范要求 `retry:` 仅允许 0-9 数字字符） */
const RETRY_DIGITS_REGEX = /^\d+$/;

/** 防 OOM 单行与单条事件最大缓冲上限（字符数） */
const MAX_LINE_CHARS = 1024 * 1024;
const MAX_EVENT_CHARS = 5 * 1024 * 1024;

/** SSE 解析器事件派发回调 */
export type SSEParserDispatch = (event: SSEEvent<string>) => void;

/** SSE 服务端 `retry:` 控制字段即时回调 */
export type SSEParserRetryHandler = (retryMs: number) => void;

/**
 * 流式 SSE 协议状态机解析器（零外部依赖，可独立用于浏览器流、Node 流与单元测试）。
 */
export class SSEParser {
  private decoder = new TextDecoder('utf-8');
  private readonly onDispatch: SSEParserDispatch;
  private readonly onRetry?: SSEParserRetryHandler;

  /** 上一分片末尾尚未遇到换行符的残留文本 */
  private lineBuffer = '';
  /** 标记上一分片是否以 `\r` 结尾，用于在下一分片开头跳过紧随的 `\n` */
  private pendingCR = false;
  /** 标记是否已处理过流首行（BOM 仅允许在流首剥离一次） */
  private hasSeenFirstLine = false;

  /** 当前正在拼装的事件状态字段 */
  private eventType = '';
  private dataLines: string[] = [];
  private dataCharsCount = 0;
  private currentEventId: string | undefined;
  private lastDispatchedId: string | undefined;
  private retryInterval: number | undefined;

  /**
   * @param onDispatch - 每解析出一条完整事件时的同步派发回调
   * @param initialLastEventId - 可选初始断点 ID
   * @param onRetry - 可选 `retry:` 字段即时回调（支持无 `data:` 的纯控制帧）
   */
  constructor(
    onDispatch: SSEParserDispatch,
    initialLastEventId?: string,
    onRetry?: SSEParserRetryHandler
  ) {
    this.onDispatch = onDispatch;
    this.lastDispatchedId = initialLastEventId;
    this.currentEventId = initialLastEventId;
    this.onRetry = onRetry;
  }

  /** 获取最近一次已派发事件携带的有效 `id`（供重连 `Last-Event-ID` 使用） */
  get lastEventId(): string | undefined {
    return this.lastDispatchedId;
  }

  /**
   * 喂入一段原始字节流分片并增量解析派发事件。
   */
  feed(chunk: Uint8Array): void {
    const text = this.decoder.decode(chunk, { stream: true });
    if (text.length > 0) {
      this.consumeText(text);
    }
  }

  /**
   * 直接喂入已解码文本（便于纯文本单元测试或自定义解码管线调用）。
   */
  feedText(text: string): void {
    if (text.length > 0) {
      this.consumeText(text);
    }
  }

  /**
   * 在流正常 EOF 时冲刷 `TextDecoder` 残余字节。
   * 遵循 WHATWG Event Stream §9.2.6：未以空行终止的残缺尾事件必须丢弃，避免派发被截断的脏数据。
   */
  flush(): void {
    const tail = this.decoder.decode();
    if (tail.length > 0) {
      this.consumeText(tail);
    }
    this.lineBuffer = '';
    this.pendingCR = false;
    this.eventType = '';
    this.dataLines = [];
    this.dataCharsCount = 0;
    this.retryInterval = undefined;
  }

  /**
   * 重连前重置解码器、行缓冲与半成品事件状态，但保留 `lastEventId` 以便断点续传。
   */
  resetForReconnect(): void {
    this.decoder = new TextDecoder('utf-8');
    this.lineBuffer = '';
    this.pendingCR = false;
    this.hasSeenFirstLine = false;
    this.eventType = '';
    this.dataLines = [];
    this.dataCharsCount = 0;
    this.retryInterval = undefined;
    this.currentEventId = this.lastDispatchedId;
  }

  /**
   * 增量扫描文本中的行分隔符（`\r\n` / `\n` / `\r`），逐行交由 `processLine` 处理。
   */
  private consumeText(text: string): void {
    let start = 0;

    // 若上一个分片以 `\r` 结尾且当前分片以 `\n` 开头，合并视为同一个 CRLF 换行
    if (this.pendingCR) {
      this.pendingCR = false;
      if (text.charCodeAt(0) === 10) {
        start = 1;
      }
    }

    for (let i = start; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code === 10 || code === 13) {
        const segmentLen = i - start;
        if (this.lineBuffer.length + segmentLen > MAX_LINE_CHARS) {
          throw new SSEError('SSE 单行长度超过安全缓冲上限', {
            kind: 'protocol',
            retryable: false
          });
        }
        const line = this.lineBuffer + text.slice(start, i);
        this.lineBuffer = '';
        this.processLine(line);

        if (code === 13) {
          if (i + 1 < text.length) {
            if (text.charCodeAt(i + 1) === 10) {
              i += 1;
            }
          } else {
            // `\r` 位于分片最末字节，记录标记供下一分片开头消费可能紧随的 `\n`
            this.pendingCR = true;
          }
        }
        start = i + 1;
      }
    }

    if (start < text.length) {
      const remainder = text.slice(start);
      if (this.lineBuffer.length + remainder.length > MAX_LINE_CHARS) {
        throw new SSEError('SSE 单行长度超过安全缓冲上限', {
          kind: 'protocol',
          retryable: false
        });
      }
      this.lineBuffer += remainder;
    }
  }

  /**
   * 按 WHATWG Event Stream 规则解析单行字段。
   */
  private processLine(rawLine: string): void {
    let line = rawLine;
    if (!this.hasSeenFirstLine) {
      this.hasSeenFirstLine = true;
      // 仅在流首行剔除可能出现的 UTF-8 BOM（U+FEFF）
      if (line.charCodeAt(0) === 0xfeff) {
        line = line.slice(1);
      }
    }

    // 空行代表一条完整事件边界，触发派发
    if (line.length === 0) {
      this.dispatchIfReady();
      return;
    }

    // 冒号开头为服务端注释/心跳行（如 `: keep-alive`），按规范静默忽略
    if (line.charCodeAt(0) === 58) {
      return;
    }

    const colonIndex = line.indexOf(':');
    let field: string;
    let value: string;

    if (colonIndex === -1) {
      field = line;
      value = '';
    } else {
      field = line.slice(0, colonIndex);
      // 规范规定仅剥离冒号后的第一个空格（U+0020），保留后续真实缩进空格
      const valueStart = line.charCodeAt(colonIndex + 1) === 32 ? colonIndex + 2 : colonIndex + 1;
      value = line.slice(valueStart);
    }

    switch (field) {
      case 'event':
        this.eventType = value;
        break;
      case 'data':
        this.dataCharsCount += value.length + 1;
        if (this.dataCharsCount > MAX_EVENT_CHARS) {
          throw new SSEError('SSE 单条事件载荷超过安全缓冲上限', {
            kind: 'protocol',
            retryable: false
          });
        }
        this.dataLines.push(value);
        break;
      case 'id':
        // WHATWG 规范：包含 NUL (U+0000) 的 id 字段必须忽略
        if (!value.includes('\0')) {
          this.currentEventId = value;
        }
        break;
      case 'retry':
        if (RETRY_DIGITS_REGEX.test(value)) {
          const parsedRetry = Number.parseInt(value, 10);
          if (Number.isSafeInteger(parsedRetry)) {
            this.retryInterval = parsedRetry;
            this.onRetry?.(parsedRetry);
          }
        }
        break;
      default:
        // 未知字段按规范静默忽略
        break;
    }
  }

  /**
   * 若存在有效 `data` 行，组装事件并派发。
   */
  private dispatchIfReady(): void {
    if (this.dataLines.length === 0) {
      // 按规范：无 data 行时丢弃残留的 eventType，不触发业务消息
      this.eventType = '';
      this.retryInterval = undefined;
      return;
    }

    const rawData = this.dataLines.join('\n');
    const eventName = this.eventType || 'message';
    this.lastDispatchedId = this.currentEventId;

    const event: SSEEvent<string> = {
      event: eventName,
      data: rawData,
      rawData,
      id: this.lastDispatchedId,
      retry: this.retryInterval
    };

    // 派发前重置单条事件的瞬态字段，防止回调抛错污染下一条事件
    this.eventType = '';
    this.dataLines = [];
    this.dataCharsCount = 0;
    this.retryInterval = undefined;

    this.onDispatch(event);
  }
}
