/*
 * @Author: yolo
 * @Date: 2025-09-28 15:18:54
 * @LastEditors: yolo
 * @LastEditTime: 2026-01-28 16:42:05
 * @FilePath: /web/src/utils/index.ts
 * @Description: 封装公共工具类
 */
export interface DebouncedFunction<T extends (...args: never[]) => void> {
  (this: ThisParameterType<T>, ...args: Parameters<T>): void;
  cancel: () => void;
}

const hasControlChars = (value: string): boolean => {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
};

/**
 * 严格校验站内重定向路径，防范开放重定向（含 `//evil.com`、`/\evil.com` 与控制字符绕过）及 `/login` 死循环。
 */
export const isSafeRedirect = (target: unknown): target is string => {
  if (typeof target !== 'string' || target.length === 0) return false;
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
    return false;
  }
  if (target.includes('\\') || hasControlChars(target)) {
    return false;
  }
  if (target === '/login' || target.startsWith('/login?') || target.startsWith('/login#')) {
    return false;
  }

  try {
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost';
    const resolved = new URL(target, baseOrigin);
    return resolved.origin === baseOrigin;
  } catch {
    return false;
  }
};

/**
 * 转义 HTML 特殊字符，防范富文本/图表 Tooltip 等 HTML 渲染场景中的 DOM XSS。
 */
export const escapeHtml = (input: unknown): string =>
  String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export class Utils {
  /**
   * @description: 防抖（保留调用方 this 上下文，并支持 cancel 取消待执行定时器）
   * @param {T} func 需要被延迟执行的函数
   * @param {number} wait 延迟的时间（单位：毫秒）
   * @param {boolean} immediate 是否立即执行 true 在第一次触发时立即执行函数，而之后的触发延迟执行； false 只会在最后一次触发后执行
   * @return {DebouncedFunction<T>}
   */
  static debounce<T extends (...args: never[]) => void>(
    func: T,
    wait = 300,
    immediate = false
  ): DebouncedFunction<T> {
    let timeout: ReturnType<typeof setTimeout> | null = null;

    const debounced = function (this: ThisParameterType<T>, ...args: Parameters<T>) {
      const callNow = immediate && !timeout;

      if (timeout) clearTimeout(timeout);
      timeout = setTimeout(() => {
        timeout = null;
        if (!immediate) func.apply(this, args);
      }, wait);

      if (callNow) func.apply(this, args);
    } as DebouncedFunction<T>;

    debounced.cancel = () => {
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
    };

    return debounced;
  }

  static downloadFile(name: string, blob: Blob) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name; // 设置下载文件名

    try {
      document.body.appendChild(a);
      a.click();
    } finally {
      a.remove();
      // 预留充足窗口兼容 Safari/慢速设备拉起大文件下载，再释放 ObjectURL 防内存泄漏
      window.setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 30000);
    }
  }
}
