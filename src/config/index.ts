const parsedTimeout = Number(import.meta.env.VITE_API_TIMEOUT);
const appEnv = import.meta.env.VITE_APP_ENV || import.meta.env.MODE;

export const config = {
  APP_ENV: appEnv,
  IS_DEV: appEnv === 'dev',
  IS_TEST: appEnv === 'test',
  IS_PRE: appEnv === 'pre',
  IS_PROD: appEnv === 'pro',
  APP_TITLE: import.meta.env.VITE_APP_TITLE || 'Vue3 Enterprise Template',
  APP_VERSION: import.meta.env.__APP_VERSION__ || '0.0.0',
  AXIOS_BASE_URL: import.meta.env.VITE_API_BASE_URL || '/api',
  AXIOS_TIMEOUT: Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 5000,
  AUTH_REFRESH_URL: import.meta.env.VITE_AUTH_REFRESH_URL || '/auth/refresh',
  ENABLE_AUTH_MOCK: import.meta.env.DEV && import.meta.env.VITE_ENABLE_AUTH_MOCK === 'true',
  WEBSOCKET_URL: import.meta.env.VITE_WS_URL || 'ws://localhost:8091'
};
