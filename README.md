# Full Self Coder

An experiment: a Notion-like workspace built over time by autonomous Claude agents running in GitHub Actions, with no human review. Agents add a feature daily, fix issues and Sentry errors, refactor weekly, and review and auto-merge each other's PRs.

- Product vision: [`docs/product/vision.md`](docs/product/vision.md)
- Roadmap: [`docs/product/roadmap.md`](docs/product/roadmap.md)
- What shipped: `/releases` (public changelog of merges to `main`)
- Pipeline setup: [`docs/setup/pipeline.md`](docs/setup/pipeline.md)
- Agent guide: [`CLAUDE.md`](CLAUDE.md)

## Local dev

```bash
npm install && npm run db:up && npm run db:deploy && npm run dev
```
