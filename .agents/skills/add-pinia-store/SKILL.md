---
name: add-pinia-store
description: >-
  Use this skill when the user asks to create or refactor a Pinia store under
  src/store/. Enforces Pinia 3 Setup Store conventions, non-reactive boundaries
  (shallowRef/markRaw) for class/DOM/socket instances, auth state consistency,
  and cleanup actions.
---

# Add Pinia Store Workflow

Follow these steps to create a clean, type-safe Pinia 3 Setup Store in this repository.

## 1. File Placement & Naming

- Create `src/store/<domain>.ts` (`camelCase` filename).
- Export the composable store hook as `use<PascalName>Store` with matching store ID `'<domain>'`:
  ```ts
  export const use<PascalName>Store = defineStore('<domain>', () => {
    // state, getters, actions
    return { /* explicit exports */ };
  });
  ```
- Rely on Auto-Import for `defineStore`, `ref`, `shallowRef`, `computed`, etc.; import types strictly with `import type`.

## 2. State, Getters, and Reactivity Boundaries

- Always annotate complex `ref<T | null>(null)` types explicitly to satisfy `strict: true` and `strictNullChecks: true`.
- **Non-reactive external instances (critical)**:
  - When holding class instances, WebSocket/AbortController handles, chart instances, or DOM nodes, **must** use `shallowRef` or `markRaw` to prevent deep Vue Proxy wrapping bugs and performance issues.
- Expose derived state with `computed(...)`.

## 3. Lifecycle, Security & Single Source of Truth

- Provide an explicit `reset()` (or `clear()`) action so callers can cleanly tear down state on logout or error recovery.
- If the store manages authentication or user-scoped data:
  - Keep short-lived `accessToken` strictly in memory (never persist tokens in `localStorage` or `sessionStorage`); rely on backend `HttpOnly` Refresh Cookies and `src/api/http/refresh.ts` for session recovery.
  - Never log tokens, credentials, or sensitive PII to `console`.
  - On logout / 401 invalidation, call `useUserStore().clearAuth({ broadcast: true })` to reset memory state, cancel pending requests, disconnect WebSocket, and broadcast logout to sibling tabs.
- If the store will be consumed outside Vue components (such as in `src/api/http/index.ts` or router helpers), pass the shared `pinia` instance from `@/store`: `useXxxStore(pinia)`.

## 4. Validate (Do Not Commit)

1. `npm run lint`
2. `npx vue-tsc --noEmit`
3. Verify no circular imports between `src/store/`, `src/router/`, and `src/api/http/`, and **never** run `git commit` or `git push`.
