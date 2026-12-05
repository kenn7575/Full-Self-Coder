# Full Self Coder

**A Notion-like workspace that builds itself.**

Full Self Coder is an experiment in autonomous software development. A human wrote the starting point: an empty Next.js app with auth, a database, a realtime layer, a product vision and a roadmap. From then on, Claude agents running in GitHub Actions write all the code. Each day they pick the next feature, build it test-first, review each other's pull requests, merge them, deploy them and fix whatever breaks in production. No human reviews the code.

The question it tries to answer: **given a clear vision, good guardrails and a fast feedback loop, how far can an AI build a real product on its own?**

## Watch it grow: the releases page

Every merged pull request is a release, and every release stays online.

Open **`/releases`** on the live site to see the full history of what the agents shipped. Each entry shows:

- the release notes the agent wrote, in plain language
- the pull request it came from, and the issue it fixed, if any
- a **Deployment** link to that exact version of the app, frozen as it was when that release went live

So you can go back to day one, when the app was an empty shell, and click forward release by release to watch the product take shape.

## How it works

![The AI-driven DevOps pipeline](development-flow.jpg)

The diagram shows the whole loop. It has four parts.

### 1. Triggers: something gives an agent a job

- **Daily cron (05:00 UTC):** time to build a feature.
- **Weekly cron (Sunday 02:00):** time to clean up.
- **Failures become issues:** a failed Vercel deploy and a failed Firebase rules deploy each automatically open a GitHub issue labelled `auto-fix`. A Sentry error in production opens an issue labelled only `source:sentry`; the owner adds `auto-fix` after triage, because Sentry event text can come from anyone who has the public DSN. The repo owner can file an issue by hand too.

Before any agent starts, a **guard** checks the kill switch (`AGENTS_ENABLED`) and the daily run cap. For issues, it also checks that the issue is trusted and still open.

### 2. Agent jobs: Claude Code does the work

Each job runs [Claude Code](https://claude.com/claude-code) with a skill from [`.claude/skills/`](.claude/skills/):

| Job                | What it does                                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/daily-feature`   | Takes the next unchecked item in the [roadmap](docs/product/roadmap.md), writes a failing test, builds the feature, checks it in a real browser, screenshots it and ticks the roadmap. |
| `/fix-issue`       | Reproduces the bug with a failing test, finds the root cause and fixes it, either on the PR that caused it or as a new PR.         |
| `/weekly-refactor` | Removes duplication and dead code and adds missing tests without changing behaviour, keeping the full test suite green.            |

Agents hold a **read-only token**. They commit locally and write the PR title, body and screenshots to `.auto/`. Only after the agent succeeds does a trusted script, `open-pr.mjs`, run from `main` with a separate write token and open the pull request. An agent that fails publishes nothing.

### 3. Review: another agent decides whether it ships

Every PR to `main` runs two jobs:

1. **Checks:** lint, typecheck, unit tests, Firebase rules tests, build and end-to-end tests.
2. **`/review-pr`:** a separate agent reads the diff against the product vision and a fixed checklist, then returns a verdict.

A merge gate (`review-act.mjs`) then acts on the verdict:

- **Approve:** the PR is squash-merged into `main`, and its release notes appear on `/releases`.
- **Changes requested or CI red:** a fix issue is opened and the loop goes round again (at most 3 rounds).
- **Escalate:** the PR is labelled `needs-human` when it touches a protected path (CI, security rules, the pipeline itself), runs out of review rounds or fails review.

Pull requests from humans are reviewed but never auto-merged.

### 4. Deploy, and the feedback loop

A merge to `main` deploys to production. Vercel builds the app and applies database migrations, and a workflow deploys the Firebase rules if they changed.

The dashed red lines in the diagram are what makes the system self-correcting. **Runtime errors, build failures and deploy failures go back in as new `auto-fix` issues**, and the next agent picks them up. A weekly janitor job (no AI) keeps things moving: it retries stuck issues, escalates idle PRs and closes `needs-human` PRs after 7 days.

## How the app builds itself, in theory

Put together, the loop looks like this:

```
vision + roadmap ──▶ build feature ──▶ review ──▶ merge ──▶ deploy
        ▲                                 │                    │
        │                                 ▼                    ▼
   tick roadmap ◀──────────────── fix issues ◀──── errors & failures
```

- The **[vision](docs/product/vision.md)** says what to build: pages, a block editor, databases, comments, sharing, realtime collaboration and more, roughly in that order.
- The **[roadmap](docs/product/roadmap.md)** breaks the vision into small items, each the size of one pull request. Agents tick items off and may add items they find are missing.
- **Tests, review and production monitoring** catch mistakes, and every caught mistake becomes new work.

If the loop holds, the product grows by one feature a day and repairs itself along the way, until it reaches the vision. Where that breaks down is the interesting part of the experiment, and the releases page is the record.

## Guardrails

Agents run without supervision, so the limits are built into the pipeline rather than left to the agents:

- **Protected paths** ([`.github/protected-paths.json`](.github/protected-paths.json)): agents can't change CI, the merge gate, security rules or this list itself. Any PR that tries goes to a human.
- **Caps:** 3 review rounds per PR, 10 open Sentry issues, and 15 agent runs per day.
- **Kill switch:** setting `AGENTS_ENABLED=false` stops every agent at once.
- **Safe migrations:** additive or expand-then-contract only. Production data is never dropped.
- **Missing infrastructure:** when a feature needs a service the agents can't set up (email, for example), they open an `infra-request` issue for a human instead of hacking around it.

## Tech stack

Next.js 16 · React 19 · TypeScript · Tailwind and shadcn/ui · Prisma on Postgres · better-auth · Firebase (Firestore realtime event feed, Storage) · Sentry · Vercel · Vitest and Playwright · GitHub Actions and Claude Code.

## Run it locally

Needs Node, Docker and a `.env` copied from [`.env.example`](.env.example).

```bash
npm install
npm run db:up       # start Postgres in Docker
npm run db:deploy   # apply migrations
npm run dev         # http://localhost:3000
```

To sign in locally without OAuth, set `E2E_AUTH_ENABLED=true` and run `npm run seed:test-user`. The test user is `e2e@fsc.test` / `e2e-password-123`.

| Command                                         | What it runs                                    |
| ----------------------------------------------- | ----------------------------------------------- |
| `npm test`                                      | Unit tests (Vitest)                             |
| `npm run test:e2e`                              | End-to-end tests (Playwright)                   |
| `npm run firebase:emulators` + `npm run test:rules` | Firestore and Storage rules tests          |
| `npm run lint` · `npm run typecheck` · `npm run build` | Static checks and production build      |

## Learn more

- [Product vision](docs/product/vision.md): what the agents are building
- [Roadmap](docs/product/roadmap.md): the work queue, with progress
- [Pipeline setup](docs/setup/pipeline.md): how to turn the pipeline on in your own fork
- [CLAUDE.md](CLAUDE.md): the instructions every agent follows
