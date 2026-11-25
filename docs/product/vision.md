# Vision

## What we're building

A Notion-like workspace: pages, blocks, databases and collaboration, built in small daily increments until it reaches feature parity. Autonomous agents write and review the code (see `CLAUDE.md`).

## Principles

- Ship small, shippable increments daily. One PR, one user-visible outcome.
- Postgres is the source of truth for all data.
- Real-time updates flow through the Firebase event feed.
- Files live in Firebase Storage and are reached only through server-issued signed URLs.
- Accessibility is a requirement, not a polish step.
- Keyboard-first: every action reachable without a mouse.

## Architecture rules

- Use Postgres/Prisma for all data.
- Call `publishEvents(userIds, event)` (`lib/realtime/events.ts`) after any write that other users should see live.
- On the client, subscribe with `useRealtimeEvents(onEvent)` (`hooks/use-realtime-events.ts`) and refetch from the API.
- Never put content in events. Events carry ids only (`type`, `entityType`, `entityId`, `workspaceId`, `actorId`, `at`, `expireAt`).
- Never write to Firebase from the browser. The client only reads its own feed `users/{uid}/events/{autoId}`. Events expire after 24h.
- Firestore holds no business data and may be wiped at any time. Storage rules are deny-all; uploads and downloads use short-lived signed URLs issued by authenticated API routes.
- Migrations must be safe: additive or expand-then-contract. Never drop or rename a data-bearing column or table in the same PR as the code change. Never rewrite data destructively. Production data is preserved.

## Feature areas

In rough order:

1. Workspaces and members
2. Pages and nested page tree
3. Block editor: text, headings, lists, todo, toggle, code, quote, callout, divider, image
4. Slash menu
5. Drag-and-drop blocks
6. Rich text
7. Sidebar
8. Favourites
9. Trash
10. Search
11. Page icons and covers
12. Databases: table, board, list, calendar and gallery views, properties, filters, sorts
13. Relations and rollups
14. Templates
15. Comments
16. Mentions
17. Sharing and permissions
18. Real-time collaboration
19. Import and export
20. Version history
21. Offline

## Out of scope until infra exists

Email (invites, notifications). Mark such roadmap items `[blocked: infra]` and open an `infra-request` issue instead of working around the gap.
