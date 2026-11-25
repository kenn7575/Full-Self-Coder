# Self-coding pipeline — design

Date: 2026-11-25 · Status: draft for approval

## Intent

This repo is an experiment: can a codebase build itself with no human in the loop?
The product it builds is a **Notion-like workspace** that should eventually reach
feature parity with Notion. Claude invents, builds, tests, reviews, fixes, refactors
and merges on its own. Humans only watch (`/releases`, GitHub, Sentry).

**Success:** every day a new working feature reaches production without a human
touching it. Regressions show up as Sentry errors and get fixed automatically.
The code stays readable week over week.

## Goals

1. Four GitHub Actions workflows. Each runs `anthropics/claude-code-action@v1` with a
   project skill as its `prompt`:
   | # | Workflow | Trigger | Skill | Output |
   |---|---|---|---|---|
   | 1 | `daily-feature.yml` | cron, daily | `/daily-feature` | new PR |
   | 2 | `fix-issue.yml` | `issues: opened` (gated, see below) | `/fix-issue` (uses `superpowers:systematic-debugging`) | new PR, or commits to an existing PR branch |
   | 3 | `weekly-refactor.yml` | cron, weekly | `/weekly-refactor` | new PR |
   | 4 | `pr-review.yml` | `pull_request` into `main` | `/review-pr` | approve + auto-merge, or a fix issue |
2. Every agent job gets:
   - its own throwaway Postgres (GitHub Actions `services: postgres`);
   - its own Firebase emulators;
   - a Playwright browser via Playwright MCP;
   - the Sentry MCP.
3. A Sentry → GitHub webhook at `/api/webhooks/sentry` in the Next.js app. It turns each
   new Sentry issue into a GitHub issue that triggers workflow 2.
4. A public `/releases` page listing every merge to `main`. Each entry shows its release
   notes, its trigger (daily feature / fix (sentry | review | ci) / refactor), a link to
   the commit and the Vercel deployment URL for that exact version.
5. A product vision for the Notion clone, written into `CLAUDE.md`, a roadmap doc and
   the skills, so the daily agent builds toward something coherent.

## Non-goals

- Human code review or manual merge gates. Full auto is part of the experiment.
- GitHub Copilot review. It can't be triggered on demand and doesn't return a verdict
  a workflow can act on.
- A Vercel cron that creates a GitHub issue. GitHub Actions `schedule:` triggers
  directly, with one hop fewer.
- Storing releases in our own database.

## Anti-goals (failure even if it "works")

- **Runaway loops:** the reviewer and the fixer ping-pong forever, or a Sentry error
  storm opens hundreds of issues. Both are capped.
- **Strangers spending our money:** a random issue on a public repo starting a
  Claude run, or issue text steering the agent (prompt injection). Workflow 2 only
  runs for trusted authors and labels, and agents treat issue and Sentry content as
  data, not instructions.
- **Preview builds migrating the production database.**
- **Merging red builds.** Nothing merges without green checks.

## Constraints and facts this design relies on

- **`GITHUB_TOKEN` doesn't trigger workflows.** PRs, issues and pushes made with it do
  not fire `pull_request` / `issues` workflows. Every write that must chain goes through
  a **GitHub App** installation token (`actions/create-github-app-token`). The same App
  is used by the Vercel webhook route.
- **Reviewer identity.** A GitHub App can't approve a PR it authored. Workflows 1–3 author
  PRs as the App. Workflow 4 approves as `github-actions[bot]` (`GITHUB_TOKEN`; repo
  setting "Allow GitHub Actions to create and approve pull requests" on) and enables
  auto-merge with the App token, so the merge push is attributed to the App.
- **claude-code-action v1** (verified from docs): `prompt` accepts a skill invocation
  (`/daily-feature`) after `actions/checkout`. `plugin_marketplaces` /
  `plugins` install `superpowers@claude-plugins-official`. `claude_args` carries
  `--model`, `--max-turns`, `--allowedTools`, `--mcp-config <file>` and `--json-schema`.
  Output `structured_output` is a JSON string. `github_token` takes our App token.
  Auth is `claude_code_oauth_token` or `anthropic_api_key` (whichever secret is set).
  - Unverified, to check in the first run: wildcard MCP tool permissions
    (`mcp__playwright__*`) and whether repo skills need `--setting-sources`. Fallback:
    list tools explicitly.
- **Scheduled workflows** run only from the default branch. They're disabled after 60
  days of repo inactivity, which daily merges prevent.
- **Auth in tests:** the app only has GitHub OAuth. Add better-auth `emailAndPassword`,
  enabled only when `E2E_AUTH_ENABLED=true` (CI / local test), plus a seed script that
  creates a test user. Production never enables it.
- **Next.js 16.4 has breaking changes.** Agents must read `node_modules/next/dist/docs/`
  (per `AGENTS.md`) before writing Next code. Skills repeat this.
- **Sentry MCP:** the remote URL `https://mcp.sentry.dev/mcp/kennikdk/full-self-coder`
  uses OAuth by default and stays in `.mcp.json` for local use. In CI, the same URL
  accepts a token header, **`Authorization: Sentry-Bearer <user auth token>`** (not
  plain `Bearer`). The token is a Sentry **User Auth Token** with `org:read,
  project:read, project:write, team:read, team:write, event:write`, stored as secret
  `SENTRY_MCP_TOKEN`. This is separate from the `SENTRY_AUTH_TOKEN` org token used for
  source maps.
  - The docs don't confirm that the org/project-scoped path works with the header.
    The first run verifies it.
  - Fallback: stdio `npx -y @sentry/mcp-server@<pinned> --org kennikdk --project
    full-self-coder` with env `SENTRY_AUTH_TOKEN=<user token>`.

## Approaches considered

| Decision | Options | Picked | Why |
|---|---|---|---|
| Who merges | auto-merge after approval + green CI · human merge | **auto-merge** | Your call: full auto is the experiment |
| Reviewer | Claude · Copilot | **Claude** | Gives a structured verdict a workflow can gate on |
| Review findings → fix | reviewer job pushes fixes · reviewer opens a fix issue that workflow 2 handles on the PR branch | **fix issue** | One fix entry point for every source (review, Sentry, CI). Leaves an audit trail and a natural round counter |
| Daily trigger | GH Actions cron · Vercel cron → issue → action | **GH cron** | One hop fewer, no app runtime involved |
| `/releases` data | live GitHub API + cache · DB populated by webhook | **live API + cache** | Nothing to store or keep in sync; GitHub already has merged PRs, labels and deployments |

## Design

### Shared conventions (all agent workflows)

- **Branches:** `auto/feature/<slug>`, `auto/fix/<issue#>-<slug>`, `auto/refactor/<yyyy-ww>`.
- **Labels** (created by setup script):
  - Trigger labels on PRs: `trigger:daily-feature`, `trigger:fix`, `trigger:refactor`.
  - Fix source labels on issues and fix PRs: `source:sentry`, `source:review`,
    `source:ci`, `source:deploy`, `source:manual`.
  - Control labels: `auto-fix` (marks an issue workflow 2 should handle),
    `needs-human` (loop cap hit or protected path; automation stops touching it),
    `infra-request` (agent asks a human to provision a service or secret).
- **PR body template** (`.github/pull_request_template.md`, also enforced by the skills):
  ```
  ## Release notes
  <1–5 user-facing bullets>

  ## Trigger
  daily-feature | fix (sentry|review|ci|manual) — <link to issue/Sentry> | refactor

  ## What changed / How it was verified
  <tests added, commands run, screenshots>

  <!-- auto-meta: {"trigger":"fix","source":"sentry","issue":123} -->
  ```
  `/releases` reads the `auto-meta` JSON and the "Release notes" section.
- **PR opening is a workflow step, not the agent.** The agent commits to the local
  branch and writes the PR title and body to files (`.auto/pr-title.txt`,
  `.auto/pr-body.md`; `.auto/` is gitignored). After the Claude step, a shell step
  pushes the branch and runs `gh pr create` with the App token, adding the trigger and
  source labels. If the agent made no commits, the step exits cleanly with no PR.
  (Workflow 2 on a PR branch pushes to that branch instead of opening a PR.)
- **Job environment** (shared by a reusable composite action
  `.github/actions/agent-setup`): checkout (full history), Node 22, `npm ci`, Postgres
  17 service, `.env` for CI, `prisma migrate deploy`, seed test user,
  `npx playwright install --with-deps chromium`, write `.github/mcp/ci.json` with
  secrets substituted, mint App token.
- **MCP in CI** (`--mcp-config .github/mcp/ci.json`):
  - `playwright`: `npx @playwright/mcp@<pinned> --headless --isolated --browser chromium
    --viewport-size 1280x720 --output-dir .auto/screenshots`. Install the browser with
    the MCP's own `npx @playwright/mcp@<pinned> install-browser chromium` plus
    `npx playwright install-deps chromium`. The e2e suite's `@playwright/test` gets its
    own `npx playwright install chromium`. Pin versions so the browser builds match.
    Tools appear as `mcp__playwright__browser_*`.
  - `sentry`: `{"type":"http","url":"https://mcp.sentry.dev/mcp/kennikdk/full-self-coder",
    "headers":{"Authorization":"Sentry-Bearer ${SENTRY_MCP_TOKEN}"}}` (see Constraints)
  - The built-in GitHub MCP from the action stays on.
- **Permissions:** generous `--allowedTools`: `Read, Edit, Write, Glob, Grep,
  Bash(npm:*), Bash(npx:*), Bash(node:*), Bash(git:*), Bash(gh:*), Bash(curl:*),
  Bash(psql:*)`, the basic shell utilities, and the MCP tools. The agent gets
  everything it needs to build and verify. The job's token scopes and the runner
  sandbox are the blast-radius limit.
- **Screenshots:** saved under `.auto/screenshots/`, uploaded as a workflow artifact.
  They're also pushed to an orphan `screenshots` branch so the PR body can embed them
  inline. (The repo is public, so raw URLs render.)
- **Cost and runaway caps:** job `timeout-minutes` (feature 60, fix 45, refactor 60,
  review 20). `--max-turns` per skill. `--model` from repo variable `CLAUDE_MODEL`
  (default `claude-opus-5-5`). `concurrency` groups so only one daily-feature and one
  refactor run at a time, and one fix per issue.

### Workflow 1 — daily feature (`/daily-feature`)

Cron `0 5 * * *` UTC plus `workflow_dispatch`. Skill steps:
1. Read `docs/product/vision.md` and `docs/product/roadmap.md`, `CLAUDE.md`, recent
   merged PRs (`gh pr list --state merged -L 20`) and open `auto/*` PRs, so it doesn't
   duplicate in-flight work.
2. Pick the next feature: the highest-value unchecked roadmap item that fits in one
   day's PR, or a new small idea consistent with the vision. Record the choice.
3. Build it test-first (`superpowers:test-driven-development`). Add a migration if
   needed.
4. Verify: `npm run lint`, `typecheck`, `test`, `build`, `test:e2e`. Start `next dev`,
   drive the UI with Playwright MCP, take screenshots.
5. Update `docs/product/roadmap.md` (tick the item or add the invented one) in the
   same PR.
6. Write the PR title and body files. The workflow step opens the PR with
   `trigger:daily-feature`.

### Workflow 2 — fix issue (`/fix-issue`)

Trigger `issues: [opened, labeled]`. The job runs only if the issue has `auto-fix`, not
`needs-human`, and the author is the App bot or the repo owner. Concurrency group per
issue number. Inputs to the skill come from the issue: title, body, labels, and the
`<!-- auto-meta: {...} -->` block in the issue body (`source`, `pr`, `sentryIssueId`,
`round`).

1. **Mode A, standalone** (Sentry, manual): branch `auto/fix/<n>-<slug>` off `main`,
   then a new PR labelled `trigger:fix` + `source:*`, with `Fixes #n`.
2. **Mode B, on a PR** (review or CI findings; meta has `pr`): check out that PR's head
   branch, push fix commits there, comment on the issue and close it. The push fires
   `synchronize` → workflow 4 re-reviews.
3. Skill core: invoke `superpowers:systematic-debugging` (root cause first, a failing
   test that reproduces it, then the fix), then `superpowers:verification-before-completion`.
   For Sentry issues, use the Sentry MCP to pull the stack trace, breadcrumbs and
   events.
4. If the agent can't reproduce or fix it: comment the findings on the issue, add
   `needs-human` and open no PR.

### Workflow 3 — weekly refactor (`/weekly-refactor`)

Cron `0 2 * * 0` (Sunday) plus `workflow_dispatch`. Skill: survey the code changed in
the last 7 days (`git log --since`), find duplication, dead code, inconsistent
patterns, missing tests and oversized components. Make behaviour-preserving
improvements only, with the full test suite green before and after. Update `CLAUDE.md`
and the conventions docs if a pattern was standardised. Open one PR labelled
`trigger:refactor`.

### Workflow 4 — PR review (`/review-pr`)

Trigger `pull_request: [opened, synchronize, reopened, ready_for_review]` on `main`.
Skip drafts and PRs labelled `needs-human`.

- **Job `checks`** (required status check for branch protection): Postgres service,
  `npm ci`, `prisma migrate deploy`, lint, typecheck, unit tests, build, Playwright
  e2e. This is also the CI for every PR.
- **Job `review`** (`needs: checks`, `if: always()`): the Claude step with
  `/review-pr` and a `--json-schema` verdict:
  `{ verdict: "approve" | "request_changes", summary, findings: [{severity, file, line, title, detail, fix_hint}] }`.
  The skill gets the checks result as context and looks at the diff,
  correctness, security, tests, adherence to the vision and conventions, and Next 16
  rules. It posts inline comments and a summary review (as `github-actions[bot]`).
- **Job `act`** (shell, from `structured_output`):
  - `approve` and checks green → `gh pr review --approve` (GITHUB_TOKEN), then
    `gh pr merge --auto --squash --delete-branch` (App token). Branch protection
    makes the merge wait for `checks`.
  - `request_changes` or checks red → count the existing `source:review`/`source:ci`
    issues linked to this PR. If fewer than 3: open a fix issue (App token) with
    labels `auto-fix`, `source:review` (or `source:ci`), and meta `{pr, round}`,
    containing the findings. If 3 or more: label the PR `needs-human` and stop.
  - Unmergeable (conflicts with `main`) → a fix issue with source `ci` asking to
    rebase.

### Sentry webhook — `app/api/webhooks/sentry/route.ts`

- Sentry **Internal Integration** with a webhook URL of `https://<prod>/api/webhooks/sentry`
  and "Alert Rule Action" enabled. A Sentry **issue alert rule** — "A new issue is
  created" + environment `production` → send to this integration — does the
  filtering in Sentry. The route accepts both payload shapes:
  - `Sentry-Hook-Resource: event_alert`, `action: triggered`: issue id is
    `data.event.issue_id`, plus `data.event.title / culprit / level / web_url /
    environment`. This is the primary shape.
  - `Sentry-Hook-Resource: issue`, `action: created`: `data.issue.id / shortId /
    title / culprit / level / permalink / firstSeen`. This is used if you subscribe
    the integration to issue webhooks instead. That payload carries no environment,
    so filtering relies on the Sentry project setup.
  - Anything else → 200 no-op.
- Signature: `Sentry-Hook-Signature` = HMAC-SHA256 hex of the **raw body bytes**
  (read with `request.text()` before any JSON parse), keyed with the integration
  **Client Secret** (`SENTRY_WEBHOOK_SECRET`). Use `crypto.timingSafeEqual`. A bad
  signature → 401.
- **Sentry expects a response within 1 s.** Verify, then return 202 immediately and
  do the GitHub work in Next's `after()` (verify the current API in
  `node_modules/next/dist/docs/`).
- **Dedupe:** search the repo for an existing issue whose body contains
  `sentry-issue:<id>`. If found, no-op.
- **Storm cap:** if 10 or more `source:sentry` issues are open, create none (log
  only).
- Create a GitHub issue via the App (`@octokit/app` or `@octokit/rest` +
  `@octokit/auth-app`): title `[Sentry] <title>`. The body has the Sentry link,
  shortId, culprit, level and first-seen time, plus the meta comment. Labels:
  `auto-fix`, `source:sentry`. This fires workflow 2.
- `lib/github.ts`: one server-only module for App auth and helpers, shared with
  `/releases`.
- Tests: unit tests for the signature check, payload mapping and dedupe/cap logic,
  with the GitHub client mocked.

### `/releases` page — `app/releases/page.tsx` (public)

- Data: `lib/releases.ts` lists closed PRs with base `main` and `merged_at != null`,
  newest first, paginated (about 30 per page). For each PR:
  - `merge_commit_sha` → commit URL.
  - Trigger and source from the labels and `auto-meta`. Notes from the "Release notes"
    section of the body. Fallback: PR title.
  - Deployment URL: the GitHub Deployments API for `sha=<full merge sha>` (and
    `per_page=100`), then the latest `success` status's `environment_url`. Vercel's
    GitHub integration writes these while its `deployment_status` events setting is
    on, which setup must keep on. The environment name is usually `Production` but
    isn't documented, and can be `Production – <project>`. Match names starting with
    "Production" and verify against the repo's Environments page. Deployment
    protection is off, so the URL is public. No deployment yet → "deploying…";
    failed → "failed".
- Cached with Next 16's caching primitives (the builder must read
  `node_modules/next/dist/docs/` for the current API). Revalidate about every 5 minutes.
- UI: a timeline list with shadcn components. Each entry: date, trigger badge, PR
  title, release-note bullets, and links (commit short SHA, deployment, PR, source
  issue).
- Linked from the home page.

### Testing infrastructure (new)

- **Vitest** for unit tests (`npm test`), for `lib/` and route handlers.
- **Playwright** for e2e (`npm run test:e2e`). Uses the CI email/password test user
  through a `storageState` login fixture. It starts the app via `webServer`.
- `scripts/seed-test-user.ts` (idempotent).
- `docker-compose.yml` stays for local dev. CI uses the Actions Postgres service on
  5432.

### Vercel production migrations

- Vercel build command: `prisma migrate deploy && next build` only when
  `VERCEL_ENV=production` (a script `scripts/vercel-build.sh`). Preview builds skip
  migrations.

### Product vision and agent guidance

- `docs/product/vision.md`: what we're building (a Notion-like workspace), the
  principles, and feature areas in rough order: pages and nested page tree, block
  editor (text, headings, lists, todo, toggle, code, quote, callout, divider, image),
  slash menu, drag-and-drop blocks, rich text, sidebar, favourites, trash, search,
  page icons and covers, databases (table, board, list, calendar, gallery views,
  properties, filters, sorts), relations and rollups, templates, comments, mentions,
  sharing and permissions, workspaces and members, real-time collaboration, import
  and export, version history, offline.
- `docs/product/roadmap.md`: a checklist derived from the vision. The daily agent ticks
  items and appends invented ones, which keeps the next pick obvious.
- `CLAUDE.md`: project overview (self-coding Notion clone experiment), the pipeline,
  commands, conventions (shadcn/base-ui, Prisma, better-auth, Next 16 docs rule,
  testing expectations), where the vision and roadmap live, and a "never" list (no
  enabling test auth in production, no editing workflows to bypass caps, no secrets in
  code).
- Skills in `.claude/skills/`: `daily-feature`, `fix-issue`, `weekly-refactor`,
  `review-pr`. Plus a shared `verify-app` skill (start Postgres-backed dev server, log
  in as the test user, drive with Playwright MCP, screenshot) that the other skills
  call.
- **Workflows and skills are self-modifiable but guarded:** agents may improve skills
  and docs. Changes under `.github/workflows/**` need the reviewer to treat them as
  high-risk. Pushing workflow changes with an App token needs the `workflows`
  permission on the App; we **do not grant it**, so agents can't change the pipeline
  itself. Instead they open an issue labelled `needs-human` proposing the change.

### Firebase (Storage + realtime events)

You're setting up a paid Firebase project. Its role is deliberately narrow:
- **Postgres stays the source of truth** for all data.
- **The server does everything through the admin SDK** (`firebase-admin`, service
  account, server-only module `lib/firebase-admin.ts`). The browser never writes to
  Firebase.
- **Firestore is only a real-time event emitter.**
  - After a Postgres write, the server writes a small change event to **each affected
    user's feed**: `users/{userId}/events/{autoId}` =
    `{type, entityType, entityId, workspaceId, actorId, at, expireAt}`.
  - Fan-out happens on the server: one doc per member, in a batched write.
  - Events carry **ids only, never content**.
  - The browser listens to its own feed with `onSnapshot` (client SDK, read-only) and
    re-fetches from our API.
  - Firestore holds no business data and can be wiped at any time. A TTL policy on
    `expireAt` (about 24 h) deletes old events.
- **Client identity:** a server route mints a Firebase custom token,
  `admin.auth().createCustomToken(userId)`, from the better-auth session. The client
  calls `signInWithCustomToken`, so `request.auth.uid` equals our user id. There's no
  Firebase sign-in UI and no custom claims, so nothing goes stale when workspace
  membership changes.
- **Fixed, hard-coded rules**, written once and protected:
  ```
  // firestore.rules
  match /users/{userId}/events/{eventId} {
    allow read: if request.auth != null && request.auth.uid == userId;
    allow write: if false;
  }
  match /{document=**} { allow read, write: if false; }
  // storage.rules
  match /{allPaths=**} { allow read, write: if false; }
  ```
- **Storage is fully server-side.** Uploads use short-lived V4 signed upload URLs
  issued by an authenticated API route, which checks access, size and content type
  and creates the Postgres row. Downloads use short-lived signed URLs, or an API route
  that checks access and redirects. These files are production data and are
  preserved.
- **Rules as code, protected path:** `firebase.json`, `.firebaserc`, `firestore.rules`
  and `storage.rules` live in the repo, with a small rules test suite
  (`@firebase/rules-unit-testing` against the emulator, `npm run test:rules` in
  `checks`). The rules files are added to the protected paths: a PR touching them is
  never auto-merged (`needs-human`). `firebase-deploy.yml` (non-agent) runs
  `firebase deploy --only firestore:rules,storage` on pushes to `main` that touch
  them, plus `workflow_dispatch` for the first deploy.
- **No Firebase MCP for agents.** The rules are fixed, and Firestore holds only
  short-lived id-only events, so the live project has nothing worth inspecting.
  Agents debug realtime and upload behaviour against their job's emulators. This
  also keeps Firebase credentials out of the agent jobs entirely.
- **Emulators in every job:** like Postgres, each workflow job runs its own Firebase
  emulators (Auth, Firestore, Storage) with `firebase emulators:start` in the
  background (needs Java, via `actions/setup-java`). The app and tests point at them
  through `NEXT_PUBLIC_FIREBASE_EMULATORS=true` (client) and the `FIRESTORE_EMULATOR_HOST`
  / `FIREBASE_AUTH_EMULATOR_HOST` / `FIREBASE_STORAGE_EMULATOR_HOST` variables (admin).
  CI never touches the real project except for the rules deploy.
- **Secrets:**
  - Actions: `FIREBASE_DEPLOY_SERVICE_ACCOUNT` (JSON; role: Firebase Rules Admin;
    used only by `firebase-deploy.yml`, never exposed to agent jobs),
    `FIREBASE_PROJECT_ID`.
  - Vercel: `NEXT_PUBLIC_FIREBASE_*` (web config, used only for the read-only listener
    and custom-token sign-in), plus `FIREBASE_ADMIN_SERVICE_ACCOUNT` (runtime: Cloud
    Datastore User, Storage Object Admin, Service Account Token Creator), and
    `FIREBASE_STORAGE_BUCKET`.
- **Effect on the roadmap:** file uploads, images and covers, and real-time
  collaboration are no longer blocked on infrastructure. Email (invites) still is.

### Secrets and setup (one-time, done by you)

`docs/setup/pipeline.md` plus `scripts/setup-github.sh` (uses `gh`) cover:
- A GitHub App with repo permissions Contents RW, Issues RW, Pull requests RW,
  Metadata R, Deployments R and Checks R, installed on the repo.
- Actions secrets: `CLAUDE_CODE_OAUTH_TOKEN`, `APP_ID`, `APP_PRIVATE_KEY`,
  `SENTRY_MCP_TOKEN`. Variables: `CLAUDE_MODEL`, `AGENT_DAILY_RUN_CAP`,
  `AGENTS_ENABLED`.
- Vercel: `repository_dispatch` events on, and `deployment_status` events kept on.
- Vercel env: `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_INSTALLATION_ID`,
  `GITHUB_REPO=kenn7575/Full-Self-Coder`, `SENTRY_WEBHOOK_SECRET`.
- Repo settings: allow auto-merge, squash-only, delete branch on merge, "Allow GitHub
  Actions to create and approve pull requests", and branch protection on `main`
  requiring the `checks` status.
- The labels.
- Sentry Internal Integration with the webhook URL and the `issue` event.
- Vercel: build command, deployment protection off, GitHub integration on.

## Left to the builder

- Exact cron minutes, max-turns values and pinned versions (Playwright MCP, Sentry MCP).
- Exact Next 16 cache API for `/releases`.
- Visual design of `/releases` (shadcn, consistent with existing pages).
- Whether to use `@octokit/app` or `@octokit/rest` + `@octokit/auth-app`.

## Decisions from the builder check

### Answered by you
- **Production data is preserved.** Migrations must be safe: additive or
  expand-then-contract, with no dropping or renaming of columns or tables that hold
  data in the same PR as the code change, and no destructive data rewrites. The
  `review-pr` skill has a migration checklist and requests changes on any unsafe
  migration. `CLAUDE.md` and the feature/refactor skills state the rule up front.
  Preview deployments never run migrations. The setup doc recommends a separate
  preview `DATABASE_URL` (e.g. a Neon branch via the Vercel integration), because
  previews sharing production would write to it.
- **The repo is public.**
  - Screenshots go to the orphan `screenshots` branch and are embedded inline in PRs.
  - `/releases` links work for everyone.
  - Fork PRs: `pr-review.yml` runs only `checks` for forks (no secrets, no Claude).
  - Workflow 2 only runs for issues authored by the App bot or the repo owner.
  - The action's `allowed_bots` lists only our App.
- **Claude auth: subscription token plus caps.**
  - Auth is `CLAUDE_CODE_OAUTH_TOKEN`.
  - **Daily run cap:** before every Claude step, a guard step counts today's agent
    runs across workflows 1–4 via the Actions API. If the count is at or above
    `AGENT_DAILY_RUN_CAP` (repo variable, default 15), it skips. A skipped fix
    issue gets a comment and the `auto-fix` label stays, so the next weekly run or a
    re-label can retry.
  - **Kill switch:** repo variable `AGENTS_ENABLED=false` makes every agent job a
    no-op.
  - **Usage-limit failures:** the run fails, nothing is merged, and the next trigger
    tries again.
- **Outside services are requested through an issue.** When a roadmap item needs
  infrastructure or a secret the agent can't provision, the agent:
  - opens a `needs-human` issue labelled `infra-request`, stating what's needed and
    why;
  - marks the roadmap item `[blocked: infra #n]`;
  - picks something else.

  Agents never work around a missing service in a way that would have to be undone
  (e.g. storing images as base64 in Postgres).

### My calls (check these)
- **Protecting the pipeline from itself.**
  - The `review` job checks out `main` as its trusted workspace: skills, settings,
    the setup action and the MCP config. It reads the PR through `gh pr diff` and
    `git fetch origin pull/<n>/head`, so a PR can't rewrite the reviewer that judges
    it.
  - Any PR touching `.github/**`, `.claude/settings.json`,
    `.claude/skills/review-pr/**`, `firestore.rules` or `storage.rules` is never
    auto-merged. It's labelled `needs-human`.
  - The App has no `workflows` permission.
  - Agents may freely improve other skills and docs.
- **Failed production deploys open a fix issue.** `deploy-watch.yml` is a non-agent
  shell job on `repository_dispatch` types `vercel.deployment.error` and
  `vercel.deployment.failed` (Vercel's recommended mechanism; the payload has `url`,
  `environment`, `git.sha`). For `environment == production`, it opens a fix issue
  (`auto-fix`, `source:deploy`) for the SHA, with the Vercel link. Dedupe is by SHA.
  `/releases` shows such releases as failed.
- **PRs not opened by the bot.** Every PR into `main` runs `checks`. Claude reviews
  non-fork PRs and posts comments. Only PRs from `auto/*` branches authored by the App
  get approved and auto-merged, and only they get fix issues. Your own PRs and
  Dependabot PRs get reviewed but are left to you.
- **Stuck `needs-human` items.** The weekly refactor workflow runs a pre-step that
  closes `needs-human` PRs older than 7 days. It comments why, and un-ticks the
  roadmap item so a future daily run can retry it more simply. `infra-request` issues
  are never auto-closed.
- **Sentry noise:** the webhook ignores events whose environment isn't `production`.
