---
name: add-api-service
description: >-
  Use this skill when the user asks to add or extend a backend API module,
  service endpoint, or request/response TypeScript types under src/api/services/.
  Enforces the project's http wrapper contract, paired Request/Response types,
  caching/cancellation options, and anti-IDOR security checks.
---

# Add API Service Workflow

Follow these steps to create or extend a domain API module under `src/api/services/`.

## 1. Define Domain Location

- Choose a `camelCase` domain directory: `src/api/services/<domain>/`.
- Split types and endpoints into two files:
  - `src/api/services/<domain>/types.ts`
  - `src/api/services/<domain>/index.ts`

## 2. Author Type Definitions (`types.ts`)

- Group paired `Request` and `Response` types per operation (matching the pattern in `src/api/services/user/types.ts`):
  ```ts
  export interface GetOrderList {
    Request: {
      pageNum: number;
      pageSize: number;
      keyword?: string;
    };
    Response: {
      list: OrderItem[];
      total: number;
    };
  }
  ```
- Strict TS rules: no `any`, explicit nullable unions where applicable, and assume `noUncheckedIndexedAccess: true`.
- **Security & anti-IDOR review**:
  - Do not design client parameters that assert privileged identity or override ownership (e.g., passing `role`, `isAdmin`, or trusting client-supplied `userId` for personal resources) when the backend should derive them from the authenticated session/token.
  - Never pass long-lived tokens or secrets in URL query parameters.

## 3. Implement Endpoints (`index.ts`)

- Always use `import { http } from '@/api/http';` and `import type { ... } from './types';` (`verbatimModuleSyntax: true`).
- Never import `axios` directly in service files.
- Match the default envelope `CommonResponse<T> = { code: string; message: string; data: T }` (`code === '200'` means success):
  ```ts
  export const getOrderList = (params: GetOrderList['Request']) =>
    http.get<GetOrderList['Response'], GetOrderList['Request']>({
      url: '/order/list',
      params
    });
  ```
- Explicitly verify request options when non-default behavior is needed:
  - `config: { ignoreLoading: false }` to show global fullscreen loading (default `true` is silent).
  - `customizeOpt: { autoCancelRequests: false }` for critical init/mutation requests that must survive route changes (default `true`).
  - `customizeOpt: { useBodyForDelete: true }` when a `DELETE` endpoint expects a request body instead of query params.
  - `customizeOpt: { strategy, ttl, httpConditionalCache }` or `src/api/http/cacheRules.ts` for cacheable `GET` endpoints.
  - `config: { responseType: 'blob' }` for file downloads.

## 4. Register in API Aggregator

Export the new service module in `src/api/index.ts`:
```ts
import * as <domain>Api from './services/<domain>';
```
and include `<domain>Api` in the default export object.

## 5. Validate (Do Not Commit)

1. `npm run lint`
2. `npx vue-tsc --noEmit`
3. Verify spelling of exported identifiers and endpoints, ensure no sensitive data is logged, and **never** run `git commit` or `git push`.
