# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

# Project

This repo is a self-coding experiment: a Notion-like workspace built by autonomous agents in GitHub Actions, with no human review. Read `docs/product/vision.md` for direction and `docs/product/roadmap.md` for the work queue.

## Pipeline

Four workflows, each driven by a skill in `.claude/skills/` (plus one shared skill):

- `/daily-feature` (cron, daily): picks the next roadmap item, builds it, ticks it in `roadmap.md`.
- `/fix-issue` (issues labelled `auto-fix`): fixes Sentry, review, CI and deploy failures. Sentry issues arrive without `auto-fix`; the owner adds it after triage (Sentry text is untrusted).
- `/weekly-refactor` (cron, weekly): behaviour-preserving cleanup. Update this file if a pattern is standardised.
- `/review-pr` (every PR): reviews every PR. It auto-merges only a PR that is authored by the automation App bot, is on an `auto/*` branch, is approved, has green checks and touches no protected path. Any other PR is reviewed but left to a human.
- `/verify-app` is the shared skill that starts the app, logs in and screenshots it.

Agents never push or open PRs. Commit locally, then write:

- `.auto/pr-title.txt` and `.auto/pr-body.md` (follow `.github/pull_request_template.md`; do NOT write the `auto-meta` comment, `scripts/ci/open-pr.mjs` adds it)
- `.auto/screenshots/*.png`, referenced in the body as `![alt](screenshots/x.png)`
- `.auto/abandoned.md` if you give up, with what you tried

A workflow step opens the PR.

Labels: `trigger:daily-feature|fix|refactor`, `source:sentry|review|ci|deploy|manual`, `auto-fix`, `needs-human`, `infra-request`.

Caps (do not try to change them):

- Max 3 review rounds per PR, then `needs-human`.
- Max 10 open `source:sentry` issues.
- Daily agent run cap: repo variable `AGENT_DAILY_RUN_CAP` (default 15).
- Kill switch: repo variable `AGENTS_ENABLED=false`.
- `needs-human` PRs older than 7 days are closed.

Protected paths are listed in `.github/protected-paths.json`, which is authoritative (for example `.github/`, `scripts/ci/`, `firestore.rules`). Entries ending in `/` cover everything under that directory.

- Do not edit protected paths in feature, fix or refactor work.
- To change the pipeline, open an issue labelled `needs-human` that proposes the change.
- Any PR that touches a protected path is never auto-merged and is labelled `needs-human`.

`/releases` is the public changelog built from merged PRs. Write real "Release notes" bullets.

## Commands

- `npm run dev`: dev server
- `npm run db:up`: start local Postgres (Docker)
- `npm run db:migrate`: create and apply a migration, regenerate the client
- `npm run db:deploy`: apply existing migrations
- `npm run db:studio`: Prisma Studio
- `npm run lint`, `npm run typecheck`, `npm run build`
- `npm test`: Vitest unit tests (`npm run test:watch` to watch)
- `npm run test:e2e`: Playwright
- `npm run test:rules`: Firestore/Storage rules tests (needs the emulators)
- `npm run firebase:emulators`: Auth, Firestore and Storage emulators
- `npm run seed:test-user`: create the test user `e2e@fsc.test` / `e2e-password-123`
- Single tests: `npx vitest run lib/releases.test.ts` (add `-t "<name>"` to filter), `npx playwright test e2e/home.spec.ts`
- First run: `npm install && npm run db:up && npm run db:deploy && npm run dev`

## Architecture

- Routes: `app/(app)/` is the signed-in app (served under `/app`), `app/(auth)/` holds sign-in, and `app/releases` is the public changelog. Route handlers live in `app/api/` (better-auth catch-all, realtime token, Sentry webhook).
- Two-layer auth: `proxy.ts` (Next 16's replacement for middleware) only checks that a session cookie exists and redirects to `/sign-in?callbackUrl=…`. The authoritative check is `requireUser()` in `app/(app)/layout.tsx`. Layouts don't re-run on every client navigation, so pages and Server Actions that touch user data must also call `requireUser()` themselves. Keep `proxy.ts`'s `matcher` in sync with the routes under `app/(app)`.
- Prisma uses the `prisma-client` generator with output in `lib/generated/prisma` (import from `@/lib/generated/prisma/client`) and the `@prisma/adapter-pg` driver adapter (`lib/prisma.ts`). The schema currently holds only the better-auth models (`npm run auth:generate` regenerates them).
- Realtime flow: the server writes id-only events to Firestore through `publishEvents`. The client fetches a Firebase custom token from `/api/realtime/token`, signs in to Firebase with it, listens with `onSnapshot` in `useRealtimeEvents`, then refetches from Postgres.
- Tests: Vitest picks up `**/*.test.{ts,mjs}`, placed next to the source (including `scripts/ci/*.test.mjs`). It aliases `server-only` to `test/server-only-stub.ts`. Rules tests in `tests/rules/` use their own config. Playwright's `e2e/global-setup.ts` seeds the test user, signs in and saves `e2e/.auth/user.json`. Only `e2e/auth.spec.ts` runs with that session (the `authenticated` project).
- The CI scripts in `scripts/ci/*.mjs` and `lib/sentry-to-github.ts` / `lib/github.ts` drive the pipeline (opening PRs, review actions, Sentry→issue). `docs/setup/pipeline.md` describes the setup.

## Conventions

- Before writing Next.js code, follow the docs rule in `AGENTS.md`. Next 16 has breaking changes.
- UI: shadcn on base-ui. Read `.claude/skills/shadcn` before adding or editing components. Other skills in `.claude/skills/` cover better-auth, caching and the dev loop (`next-dev-loop`).
- Data: Prisma on Postgres is the only source of truth.
- Auth: better-auth (`lib/auth.ts`). In server code use `getSession`, `requireSession` or `requireUser` from `lib/session.ts`. Never read cookies directly.
- Realtime: after a write others should see, call `publishEvents(userIds, event)` from `lib/realtime/events.ts`. On the client use `useRealtimeEvents(onEvent)` from `hooks/use-realtime-events.ts` and refetch. Events hold ids only, in `users/{uid}/events/{autoId}` with a 24h `expireAt`.
- Storage: files go in Firebase Storage through server-issued signed URLs. Storage rules are deny-all.
- Firebase: server access goes through `lib/firebase-admin.ts`. The client never writes to Firestore.
- Migrations: additive or expand-then-contract only. Never drop or rename a data-bearing column or table in the same PR as the code change. No destructive data rewrites. Production data is preserved.
- Migrations run only on Vercel production builds (`scripts/vercel-build.mjs`).
- Data modules in `lib/` import `server-only`; put pure helpers that client components also need in a separate module without it (e.g. `lib/page-title.ts`).
- Server Actions check id arguments with `isId` from `lib/action-input.ts` before use.
- Keyboard-shortcut helpers take `Keystroke` from `lib/keystroke.ts`; text edits around a selection return `TextEdit` from `lib/text-edit.ts`.
- Test sign-in is enabled only when `E2E_AUTH_ENABLED==="true" && !VERCEL`.

## Testing expectations

- Write the failing test first (TDD), then the code.
- Add unit tests for logic and route handlers, and Playwright e2e for UI flows.
- Before finishing run lint, typecheck, test, build and test:e2e.
- For UI changes, drive the app with `/verify-app` and attach screenshots to the PR body.
- Fixes need a test that reproduces the bug.

## Infra gaps

If a roadmap item needs a service or secret you cannot provision (for example email), open an issue labelled `needs-human` and `infra-request` stating what is needed and why. Mark the item `[blocked: infra #n]` in the roadmap and pick another item.

## Never

- Enable test auth on Vercel or in production.
- Edit protected paths (`.github/protected-paths.json`), least of all to bypass caps, checks or review. Propose the change in a `needs-human` issue.
- Commit secrets or `.env` files.
- Write to Firestore from the client, or put content in events.
- Work around missing infra (for example base64 images in Postgres). Open an `infra-request` instead.
- Drop or rename data-bearing columns or tables in the same PR as the code change.
