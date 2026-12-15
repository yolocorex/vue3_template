---
name: pre-pr-check
description: >-
  Use this skill before finishing any code modification or when the user asks
  to verify, audit, or prepare changes for review/commit. Runs mandatory lint,
  TypeScript, and Stylelint checks, audits security, responsiveness, and
  cross-platform compliance, and drafts a Conventional Commit message without
  running git commit or push.
---

# Pre-PR / Pre-Delivery Check Workflow

Run this checklist after completing code edits and before handing work back to the user.

> **Hard Constraint**: Never execute `git commit`, `git push`, `git tag`, or any remote write command. Only read-only Git commands (`git status`, `git diff`) are allowed.

## 1. Mandatory Automated Checks

Run the unified cross-platform check command (`npm run check`), which executes all four gates in order:

```powershell
npm run check
```

1. **ESLint** (`npm run lint`): `0` errors and no newly introduced warnings (`no-console`, `no-debugger`, unused vars, `vue/no-v-html`, `vue/block-order`).
2. **TypeScript Type Check** (`npm run type-check`): `0` errors across both `tsconfig.app.json` (`vue-tsc`) and `tsconfig.node.json` (`tsc`).
3. **Stylelint** (`npm run lint:style`): `0` errors across `src/**/*.{css,scss,vue}`.
4. **Prettier Check** (`npm run format:check`): `0` unformatted files.

## 2. Diff & Hygiene Audit (Read-Only)

Inspect `git status --short` and `git diff --stat`:
- [ ] No manual edits to auto-generated files (`src/types/auto-imports.d.ts`, `src/types/components.d.ts`, `.eslintrc-auto-import.json`).
- [ ] No extra lockfiles created (`pnpm-lock.yaml`, `yarn.lock`); only `npm` / `package-lock.json` is used.
- [ ] No Unix-only shell commands added to scripts (`lsof`, `xargs`, `kill`, `rm -rf`, `${VAR:-...}`).
- [ ] No leftover `console.log` / `debugger` in modified files.

## 3. Security & Architecture Audit

Review modified files for:
- [ ] **Anti-IDOR & Auth**: No client-trusted privilege/ownership parameters; frontend guards treated as UX only; logout/401 cleans store, storage, pending requests, and WebSocket.
- [ ] **XSS / Secrets**: No unsanitized `v-html`; no tokens stored in `localStorage`/`sessionStorage`; no hardcoded keys/passwords; no long-lived tokens placed in URL query strings or logs.
- [ ] **Vue / Router / Pinia pitfalls**: No `defineAsyncComponent` in route definitions; non-reactive instances in Pinia use `shallowRef`/`markRaw`; `import type` used for type-only imports.

## 4. Responsive & Cross-Browser Audit (UI Changes)

If any `.vue` or `.scss`/`.css` file changed:
- [ ] Containers adapt cleanly to **PC (`>=1200px`), Tablet/iPad (`768px~1199px`), and Mobile (`<768px`)** with no hardcoded oversized widths causing horizontal overflow.
- [ ] Touch targets meet mobile ergonomics (`>=44px`) and CSS uses mainstream browser-compatible features or fallbacks.

## 5. Delivery Report

Present a concise summary to the user containing:
1. Pass/fail status of `eslint`, `vue-tsc --noEmit`, and `stylelint`
2. Any residual risks or follow-up recommendations
3. A suggested **Conventional Commits** message (e.g., `feat(pages): add responsive dashboard page`) for the user to run `git commit` themselves
