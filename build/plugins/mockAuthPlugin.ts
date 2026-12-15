import crypto from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';

interface MockUser {
  id: number;
  username: string;
}

interface AccessRecord {
  user: MockUser;
  familyId: string;
  expiresAt: number;
}

interface RefreshRecord {
  user: MockUser;
  familyId: string;
  used: boolean;
  expiresAt: number;
}

export interface MockAuthPluginOptions {
  apiBaseUrl: string;
  refreshUrl: string;
}

const REFRESH_COOKIE_NAME = 'refresh_token';
const ACCESS_TTL_MS = 2 * 60 * 1000; // 短效 Access Token：2 分钟
const REFRESH_TTL_SEC = 7 * 24 * 60 * 60; // 长效 Refresh Token：7 天
const MAX_BODY_BYTES = 64 * 1024; // 限制开发期 Mock 请求体上限（64 KB）防 OOM
const MAX_TOKEN_RECORDS = 1000;

const parseCookies = (cookieHeader?: string): Record<string, string> => {
  const result = Object.create(null) as Record<string, string>;
  if (!cookieHeader) return result;

  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) return;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      // 忽略畸形 percent-encoding，防止 URIError 击穿开发中间件
      result[key] = val;
    }
  });

  return result;
};

class PayloadTooLargeError extends Error {
  constructor() {
    super('Payload too large');
  }
}

const readJsonBody = (req: IncomingMessage): Promise<Record<string, unknown>> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        reject(new PayloadTooLargeError());
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (totalBytes === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks, totalBytes).toString('utf-8');
        const parsed = JSON.parse(raw) as unknown;
        resolve(
          typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
        );
      } catch {
        resolve({});
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      resolve({});
    });
  });

const sendJson = (res: ServerResponse, statusCode: number, payload: unknown, cookie?: string) => {
  if (res.writableEnded || res.destroyed) return;
  if (cookie) {
    res.setHeader('Set-Cookie', cookie);
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
};

const pruneTokenMap = <T extends { expiresAt: number }>(map: Map<string, T>) => {
  const now = Date.now();
  map.forEach((record, key) => {
    if (record.expiresAt <= now) {
      map.delete(key);
    }
  });
  while (map.size >= MAX_TOKEN_RECORDS) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
};

/**
 * 仅用于本地开发演示的轻量双 Token Mock 插件（apply: 'serve'，不会进入生产包）：
 * - 真实模拟 HttpOnly + SameSite=Lax Cookie 下发与作用域隔离（Path=/api/auth）
 * - 真实模拟 Refresh Token Rotation（单次轮换 + 重放检测吊销整条会话链）
 * - 生产环境 HTTPS 部署时后端须额外添加 Secure 属性
 */
export function createMockAuthPlugin(options: MockAuthPluginOptions): Plugin {
  const base = options.apiBaseUrl.replace(/\/+$/, '');
  const refreshPath = `${base}${options.refreshUrl.startsWith('/') ? options.refreshUrl : `/${options.refreshUrl}`}`;
  const loginPath = `${base}/auth/login`;
  const logoutPath = `${base}/auth/logout`;
  const expireDemoPath = `${base}/auth/mock-expire`;
  const profilePath = `${base}/user/profile`;
  const profileStatsPath = `${base}/user/profile-stats`;
  const sseDemoPath = `${base}/sse/demo`;
  const cookiePath = `${base}/auth`;

  const accessTokens = new Map<string, AccessRecord>();
  const refreshTokens = new Map<string, RefreshRecord>();

  const buildCookie = (value: string, maxAgeSec: number) =>
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=${cookiePath}; Max-Age=${maxAgeSec}`;

  const issueAccessToken = (user: MockUser, familyId: string): string => {
    pruneTokenMap(accessTokens);
    const token = `at_${crypto.randomBytes(18).toString('hex')}`;
    accessTokens.set(token, {
      user,
      familyId,
      expiresAt: Date.now() + ACCESS_TTL_MS
    });
    return token;
  };

  const issueRefreshToken = (user: MockUser, familyId: string): string => {
    pruneTokenMap(refreshTokens);
    const token = `rt_${crypto.randomBytes(24).toString('hex')}`;
    refreshTokens.set(token, {
      user,
      familyId,
      used: false,
      expiresAt: Date.now() + REFRESH_TTL_SEC * 1000
    });
    return token;
  };

  const revokeFamily = (familyId: string) => {
    accessTokens.forEach((record, key) => {
      if (record.familyId === familyId) accessTokens.delete(key);
    });
    refreshTokens.forEach((record, key) => {
      if (record.familyId === familyId) refreshTokens.delete(key);
    });
  };

  const verifyAccessToken = (
    req: IncomingMessage
  ): { token: string; record: AccessRecord } | null => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    const record = accessTokens.get(token);
    if (!record || record.expiresAt <= Date.now()) {
      if (record) accessTokens.delete(token);
      return null;
    }
    return { token, record };
  };

  return {
    name: 'vite-plugin-dev-auth-mock',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          const pathname = (req.url || '').split('?')[0];
          const method = (req.method || 'GET').toUpperCase();

          // 1. 登录：签发短效 Access Token + HttpOnly Refresh Cookie
          if (method === 'POST' && pathname === loginPath) {
            const body = await readJsonBody(req);
            const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
            const user: MockUser = {
              id: 1,
              username: rawUsername || 'jack'
            };
            const familyId = crypto.randomBytes(12).toString('hex');
            const accessToken = issueAccessToken(user, familyId);
            const refreshToken = issueRefreshToken(user, familyId);

            sendJson(
              res,
              200,
              {
                code: '200',
                message: '登录成功',
                data: {
                  accessToken,
                  expiresIn: ACCESS_TTL_MS / 1000,
                  user
                }
              },
              buildCookie(refreshToken, REFRESH_TTL_SEC)
            );
            return;
          }

          // 2. 刷新：校验 HttpOnly Cookie + Refresh Token Rotation 防重放
          if (method === 'POST' && pathname === refreshPath) {
            const cookies = parseCookies(req.headers.cookie);
            const currentRefresh = cookies[REFRESH_COOKIE_NAME];
            const record = currentRefresh ? refreshTokens.get(currentRefresh) : undefined;

            if (!currentRefresh || !record || record.expiresAt <= Date.now()) {
              if (currentRefresh) refreshTokens.delete(currentRefresh);
              sendJson(
                res,
                401,
                { code: '401', message: 'Refresh Token 缺失或已过期', data: null },
                buildCookie('', 0)
              );
              return;
            }

            // 检测到已作废的旧 Refresh Token 被重放：立即吊销整条会话链
            if (record.used) {
              revokeFamily(record.familyId);
              sendJson(
                res,
                401,
                { code: '401', message: '检测到刷新令牌重放风险，会话已强制吊销', data: null },
                buildCookie('', 0)
              );
              return;
            }

            record.used = true;
            const nextRefreshToken = issueRefreshToken(record.user, record.familyId);
            const nextAccessToken = issueAccessToken(record.user, record.familyId);

            sendJson(
              res,
              200,
              {
                code: '200',
                message: '令牌刷新成功',
                data: {
                  accessToken: nextAccessToken,
                  expiresIn: ACCESS_TTL_MS / 1000,
                  user: record.user
                }
              },
              buildCookie(nextRefreshToken, REFRESH_TTL_SEC)
            );
            return;
          }

          // 3. 登出：撤销服务端会话链并清除 HttpOnly Cookie
          if (method === 'POST' && pathname === logoutPath) {
            const cookies = parseCookies(req.headers.cookie);
            const currentRefresh = cookies[REFRESH_COOKIE_NAME];
            const record = currentRefresh ? refreshTokens.get(currentRefresh) : undefined;
            if (record) {
              revokeFamily(record.familyId);
            }

            sendJson(
              res,
              200,
              { code: '200', message: '已退出登录', data: null },
              buildCookie('', 0)
            );
            return;
          }

          // 4. 演示专用：手动令当前 Access Token 立即失效，保留 HttpOnly Refresh Cookie
          if (method === 'POST' && pathname === expireDemoPath) {
            const verified = verifyAccessToken(req);
            if (verified) {
              accessTokens.forEach((record, key) => {
                if (record.familyId === verified.record.familyId) {
                  accessTokens.delete(key);
                }
              });
            } else {
              accessTokens.clear();
            }
            sendJson(res, 200, {
              code: '200',
              message: '当前 Access Token 已模拟过期（HttpOnly Refresh Cookie 仍有效）',
              data: null
            });
            return;
          }

          // 5. 受保护业务接口示例（验证 Bearer 鉴权与并发 401 自动重放）
          if (method === 'GET' && (pathname === profilePath || pathname === profileStatsPath)) {
            const verified = verifyAccessToken(req);
            if (!verified) {
              sendJson(res, 401, {
                code: '401',
                message: 'Access Token 无效或已过期',
                data: null
              });
              return;
            }

            sendJson(res, 200, {
              code: '200',
              message: 'ok',
              data: {
                id: verified.record.user.id,
                username: verified.record.user.username,
                role: pathname === profileStatsPath ? 'stats-reader' : 'architect',
                serverTime: new Date().toISOString(),
                tokenPrefix: `${verified.token.slice(0, 12)}...`
              }
            });
            return;
          }

          // 6. 开发期 Fetch SSE 演示流端点（支持 POST JSON 与 Last-Event-ID 断点续传）
          if ((method === 'POST' || method === 'GET') && pathname === sseDemoPath) {
            const body = method === 'POST' ? await readJsonBody(req) : {};
            const prompt =
              typeof body.prompt === 'string' && body.prompt.trim()
                ? body.prompt.trim()
                : '企业级架构亮点';
            const lastIdHeader = String(req.headers['last-event-id'] || '');
            const parsedCursor = lastIdHeader.startsWith('sse-')
              ? Number.parseInt(lastIdHeader.slice(4), 10)
              : 0;
            const startIdx = Number.isInteger(parsedCursor) && parsedCursor >= 0 ? parsedCursor : 0;

            const segments = [
              `已接收主题「${prompt}」：`,
              '1）网络层采用依赖注入适配器，Axios / SSE / WebSocket 彻底解耦且零循环依赖；',
              '2）鉴权采用内存短效 Access Token + HttpOnly Refresh Cookie 与并发 401 单飞刷新；',
              '3）工作台支持独立技术 Demo 模块自动发现与企业级可拖拽多页签。'
            ];

            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            res.write(': connected\n\n');

            let cursor = startIdx;
            const timer = setInterval(() => {
              if (res.writableEnded || res.destroyed) {
                clearInterval(timer);
                return;
              }
              if (cursor >= segments.length) {
                clearInterval(timer);
                res.end();
                return;
              }
              const id = `sse-${cursor + 1}`;
              const payload = JSON.stringify({ index: cursor + 1, text: segments[cursor] });
              res.write(`id: ${id}\nevent: delta\ndata: ${payload}\n\n`);
              cursor += 1;
            }, 220);

            res.on('close', () => {
              clearInterval(timer);
            });
            return;
          }

          next();
        } catch (err) {
          if (err instanceof PayloadTooLargeError) {
            sendJson(res, 413, { code: '413', message: '请求体超出限制', data: null });
            return;
          }
          next(err instanceof Error ? err : new Error('Mock middleware error'));
        }
      });
    }
  };
}
