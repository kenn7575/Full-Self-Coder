# Pipeline setup

One-time checklist to turn on the self-coding pipeline. Do the steps in order, starting with step 0. Step 7 runs `scripts/setup-github.sh`, which needs `gh` authenticated as the repo owner. Agents stay off until step 8 (enable agents); steps 9 and 10 are checks you run after enabling.

## How the loop works

1. Cron and `auto-fix` issues start an agent job (daily feature, fix, weekly refactor).
2. The agent commits locally and writes `.auto/*`. It only holds a read-only App token (contents read, issues write, pull requests read), so it cannot push, merge or edit PRs.
3. Only if the agent step succeeded, a workflow step mints a second App token and opens the PR (or, for a fix on an existing PR, pushes to that PR's `auto/*` branch). A failed agent run publishes nothing; the next trigger retries.
4. `checks` and the review run on every PR. The review reads the PR from a trusted checkout of `main`.
5. Branch protection on `main` requires green `checks` and one approving review. github-actions[bot] gives that approval in the `act` job, because the App can't approve its own PR. A PR is auto-merged only when it is on an `auto/*` branch by the App, is approved and has green `checks`. A new push dismisses the approval.
6. A PR that touches a protected path, or hits the 3-round cap, gets `needs-human` and is never auto-merged. The protected paths are listed in `.github/protected-paths.json`, which is authoritative and protects itself (for example `.github/`, `scripts/ci/` and the Firebase rules). The merge gate reads it from `main`, so a PR cannot change the list it is judged by.
7. Every week a janitor job labels `auto/*` PRs with no activity for 7 days `needs-human`, and re-applies `auto-fix` to `auto-fix` issues with no activity for 2 days (at most 5 per run, 2 retries per issue, then `needs-human`). `needs-human` `auto/*` PRs that sit for 7 days are closed and their branch deleted.
8. Agents only run while `AGENTS_ENABLED` is not `false`. It is set to `false` first (step 0) and enabled in step 8.
9. Failures (review, CI, production deploy) open `auto-fix` issues that feed back into step 1. Sentry errors open `source:sentry` issues without `auto-fix`; the owner adds the label after triage, because anyone with the public DSN can send Sentry events.

## Emergency stop

```bash
gh variable set AGENTS_ENABLED --body false
```

This stops every agent job, the merge loop and the weekly janitor. Re-enable with `--body true`. The setup script never sets it to `true` and never overwrites an existing value, so re-running it does not undo an emergency stop. An unset value counts as enabled, which is why step 0 sets it to `false` first.

## Daily run cap

`AGENT_DAILY_RUN_CAP` (default 15) counts every run of the agent workflows (daily feature, fix, weekly refactor, PR review) created since 00:00 UTC, except skipped and cancelled ones. Runs that the guard blocked and runs where the agent changed nothing still count. The PR review itself is never blocked by the cap, only by the kill switch.

## Secrets and variables

These lists match the `secrets.*` and `vars.*` references in `.github/workflows/`.

| Kind              | Name                                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Actions secrets   | `APP_PRIVATE_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `SENTRY_MCP_TOKEN`, `FIREBASE_DEPLOY_SERVICE_ACCOUNT`, `FIREBASE_PROJECT_ID` |
| Actions variables | `APP_ID`, `AGENTS_ENABLED`, `AGENT_DAILY_RUN_CAP`, `CLAUDE_MODEL`, `AUTOMATION_BOT_LOGIN`                                  |

`APP_ID` is a variable, not a secret: the App id is not sensitive, and a secret value is masked wherever it appears in job output, which can blank unrelated outputs such as the review verdict.

The script sets `AGENTS_ENABLED=false`, `AGENT_DAILY_RUN_CAP=15` and `CLAUDE_MODEL=claude-opus-5-5` only when each is currently unset, so re-running it keeps your values (including an engaged emergency stop). It sets `AUTOMATION_BOT_LOGIN` from `BOT_LOGIN` and `APP_ID` from `APP_ID` whenever you pass them. Secrets you add by hand.

## Checklist

### 0. Safe by default

Do this before the workflows land on `main` (before merging this branch). An unset `AGENTS_ENABLED` means enabled, so agents would otherwise start with no labels, branch protection or secrets.

- [ ] `gh variable set AGENTS_ENABLED --body false --repo kenn7575/Full-Self-Coder`

### 1. GitHub App

- [ ] Create a GitHub App with repository permissions Contents RW, Issues RW, Pull requests RW, Metadata R, Deployments R and Checks R.
- [ ] Give it **no Workflows permission** and **no Administration permission**. This is deliberate: agents can't change CI or branch protection.
- [ ] No webhook. Install it on this repo only.
- [ ] Generate a private key. Add `APP_PRIVATE_KEY` as an Actions secret and the App id as the repository **variable** `APP_ID` (or run the script with `APP_ID=<id>`).
- [ ] Note its bot login, in the form `<slug>[bot]`, and set the repo variable `AUTOMATION_BOT_LOGIN` (or run the script with `BOT_LOGIN='<slug>[bot]'`).
- [ ] For the Vercel `/releases` page, also add `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_INSTALLATION_ID` and `GITHUB_REPO=kenn7575/Full-Self-Coder` in Vercel (step 6). The Vercel `GITHUB_APP_*` values duplicate the Actions `APP_ID` / `APP_PRIVATE_KEY` on purpose: they are different runtimes (Vercel app vs. Actions jobs) using the same App.
- [ ] Optional: add a Vercel access token as `VERCEL_TOKEN` in Vercel so each `/releases` entry links its public `*.vercel.app` deployment. Without it entries say "deployed" with no link, because the Vercel commit status only points at the (private) Vercel dashboard.

### 2. Claude token

- [ ] Run `claude setup-token` and store the result as the Actions secret `CLAUDE_CODE_OAUTH_TOKEN`.

### 3. Sentry token for agents

- [ ] Create a Sentry User Auth Token with scopes `org:read`, `project:read`, `project:write`, `team:read`, `team:write`, `event:write`.
- [ ] Store it as the Actions secret `SENTRY_MCP_TOKEN`.

### 4. Sentry webhook

- [ ] Create a Sentry Internal Integration. Webhook URL `https://<prod-domain>/api/webhooks/sentry`, Alert Rule Action on, `issue` event.
- [ ] Put its Client Secret in Vercel as `SENTRY_WEBHOOK_SECRET`.
- [ ] Add an issue alert rule: "A new issue is created", environment `production`, action: this integration.
- [ ] Put the project's DSN (Project Settings → Client Keys) in Vercel Production as `NEXT_PUBLIC_SENTRY_DSN`. Sentry stays off without it.
- [ ] Put an auth token for source map upload in Vercel as `SENTRY_AUTH_TOKEN` (optional).

### 5. Firebase

- [ ] Enable Firestore (native mode) and Storage.
- [ ] Enable the TTL policy. This is required: the realtime feed's events carry a 24h `expireAt`, and without TTL they pile up.
      `gcloud firestore fields ttls update expireAt --collection-group=events --enable-ttl`
- [ ] Add the web app config to Vercel as `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, and `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` (Google Analytics; analytics stays off until it is set).
- [ ] Create a runtime service account (Cloud Datastore User, Storage Object Admin, Service Account Token Creator). Put its JSON, as a single line, in Vercel as `FIREBASE_ADMIN_SERVICE_ACCOUNT`. Also set `FIREBASE_STORAGE_BUCKET` and `GCLOUD_PROJECT` in Vercel.
- [ ] Create a deploy service account (Firebase Rules Admin). Add its JSON as `FIREBASE_DEPLOY_SERVICE_ACCOUNT`, and the project id as `FIREBASE_PROJECT_ID`, both Actions secrets.
- [ ] Run `firebase-deploy.yml` once via workflow dispatch to push the rules.

### 6. Vercel

- [ ] GitHub integration on, with `deployment_status` events kept on and `repository_dispatch` events on.
- [ ] Deployment Protection off.
- [ ] Leave the Build Command **un-overridden** in the project settings, so Vercel runs the `vercel-build` npm script (`scripts/vercel-build.mjs`). That script applies the production migrations; an override silently skips them and production runs against an old schema.
- [ ] Production env vars: everything marked "Vercel" in `.env.example`.
- [ ] Use a separate preview `DATABASE_URL` (for example a Neon branch), never the production one. Preview builds don't run migrations, but they do write data.

### 7. Bootstrap the repo

- [ ] Run `APP_ID=<id> BOT_LOGIN='<slug>[bot]' ./scripts/setup-github.sh` (or without them, then set the variables yourself). It creates the labels, sets squash-only merge with auto-merge and branch deletion, and sets the variables (see above; `AGENTS_ENABLED` stays `false`).
- [ ] It also sets `can_approve_pull_request_reviews=true` so github-actions[bot] can approve. The App cannot approve its own PR.
- [ ] Branch protection on `main` requires the `checks` status and one approving review, dismisses stale approvals and requires the last push to be approved by someone other than its pusher. No App token can therefore merge without the `act` job's approval.
- [ ] `enforce_admins` stays `false`, so you (the owner) can still merge your own PRs: as an admin, tick "Merge without waiting for requirements to be met" on the PR.
- [ ] Add the secrets the script prints at the end.

### 8. Enable agents

Only when all secrets, `APP_ID`, `AUTOMATION_BOT_LOGIN` and step 7 are in place:

- [ ] `gh variable set AGENTS_ENABLED --body true --repo kenn7575/Full-Self-Coder`

### 9. Smoke test

Run this right after step 8; `workflow_dispatch` runs are no-ops while the switch is `false`.

- [ ] Dispatch `daily-feature`. A PR opens, `checks` and the review run, it merges, and the `/releases` entry shows the deployment URL.
- [ ] Send a Sentry test error in production. A `source:sentry` GitHub issue appears. Add `auto-fix` and a fix PR follows.

### 10. First-run verification

Confirm these on the first real runs. They are version-sensitive.

- [ ] Wildcard MCP permissions work in the agent settings.
- [ ] Repo skills load without `--setting-sources`.
- [ ] The `structured_output` output of `claude-code-action` is populated when run with `--json-schema`.
- [ ] `claude-code-action` works with a `contents: read` App token in automation mode (the agent jobs no longer hand it a write token).
- [ ] The review job's workspace HEAD is still `main` after `claude-code-action` initializes (it must not check out the PR branch).
- [ ] Artifact uploads with `include-hidden-files` include the `.auto/` files.
- [ ] The Sentry scoped URL accepts `Authorization: Sentry-Bearer`.

**Sentry MCP fallback.** If `Sentry-Bearer` is rejected, replace the `sentry` entry in `.github/mcp/ci.template.json` with the stdio server. That file is a protected path, so make the change by hand.

```json
"sentry": {
  "command": "npx",
  "args": ["-y", "@sentry/mcp-server", "--org", "kennikdk", "--project", "full-self-coder"],
  "env": { "SENTRY_AUTH_TOKEN": "${SENTRY_MCP_TOKEN}" }
}
```

The stdio server reads `SENTRY_AUTH_TOKEN`. `agent-setup` renders the template with `envsubst '${SENTRY_MCP_TOKEN}'`, so only `SENTRY_MCP_TOKEN` is substituted. Keep the `"env": {"SENTRY_AUTH_TOKEN": "${SENTRY_MCP_TOKEN}"}` mapping exactly as above and envsubst fills it.
