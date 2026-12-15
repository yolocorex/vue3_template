/// <reference types="vite/client" />

type AppEnv = 'dev' | 'test' | 'pre' | 'pro';

interface ImportMetaEnv {
  readonly __APP_VERSION__: string;
  readonly VITE_APP_ENV?: AppEnv;
  readonly VITE_APP_TITLE: string;
  readonly VITE_API_BASE_URL: string;
  readonly VITE_API_TIMEOUT: string;
  readonly VITE_AUTH_REFRESH_URL: string;
  readonly VITE_ENABLE_AUTH_MOCK?: string;
  readonly VITE_WS_URL: string;
  readonly VITE_BUILD_SOURCEMAP?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
