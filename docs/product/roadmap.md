# Roadmap

Legend: `- [ ]` todo, `- [x]` done (PR #n), `[blocked: infra #n]` waiting on an infra-request issue, `(invented)` added by an agent. Pick the first unblocked unchecked item that fits one PR. Tick it in the same PR.

## Workspaces and members

- [x] Workspace model, and a personal workspace created on sign-up (PR #3)
- [x] Workspace switcher in the sidebar header (PR #8)
- [ ] Invite a member by email `[blocked: infra]`

## Pages and nested page tree

- [x] Page model, with create, rename and delete page (PR #9)
- [x] Sidebar page tree listing a workspace's pages (PR #17)
- [x] Nested pages: create a sub-page under a page (PR #18)
- [x] Expand and collapse tree nodes, remembering state (PR #20)
- [x] Breadcrumbs showing the page's ancestors (PR #21)
- [x] Move a page to a new parent from a menu (PR #22)

## Block editor

- [x] Block model, with plain text blocks (PR #23)
- [x] Headings (H1 to H3) (PR #24)
- [x] Bulleted and numbered lists (PR #25)
- [x] To-do blocks with a checkbox (PR #26)
- [x] Toggle blocks (PR #28)
- [x] Code blocks (PR #?)
- [x] Quote blocks (PR #30)
- [x] Callout blocks (PR #31)
- [x] Divider blocks (PR #32)
- [ ] Image blocks uploaded via signed URLs `[blocked: infra #33]`
- [x] Keyboard navigation between blocks with arrow keys, Enter and Backspace (PR #34)

## Slash menu

- [x] Slash menu opens on `/` and lists block types (PR #35)
- [x] Filter slash menu items by typing (PR #37)

## Drag-and-drop blocks

- [x] Drag handle to reorder blocks within a page (PR #38)
- [x] Keyboard shortcut to move a block up or down (PR #39)

## Rich text

- [x] Bold, italic and inline code marks with shortcuts (PR #40)
- [x] Links in text (PR #41)
- [x] Floating toolbar on text selection (PR #42)

## Sidebar

- [x] Collapsible sidebar with a keyboard shortcut (PR #44)

## Favourites

- [x] Favourite a page and list favourites in the sidebar (PR #?)

## Trash

- [x] Deleting a page moves it to trash (PR #?)
- [x] Trash view with restore and delete forever (PR #?)

## Search

- [x] Quick find dialog on Cmd/Ctrl+K searching page titles (PR #?)
- [x] Search block content in the quick find dialog (PR #?)

## Page icons and covers

- [x] Emoji icon for a page (PR #?)
- [ ] Cover image for a page uploaded via signed URLs `[blocked: infra #33]`

## Databases

- [ ] Database model with a table view
- [ ] Text, number and checkbox properties
- [ ] Select and date properties
- [ ] Sort a table by a property
- [ ] Filter a table by a property
- [ ] Board view grouped by a select property
- [ ] List and gallery views
- [ ] Calendar view by a date property

## Relations and rollups

- [ ] Relation property linking two databases
- [ ] Rollup property summarising related rows

## Templates

- [ ] Save a page as a template and create pages from it

## Comments

- [ ] Comment on a page

## Mentions

- [ ] Mention a member with `@` in text
- [ ] Mention a page with `@` to link it
- [ ] Email notification for a mention `[blocked: infra]`

## Sharing and permissions

- [ ] Per-page access roles for workspace members

## Real-time collaboration

- [ ] Live page tree updates across tabs and users via the event feed
- [ ] Live block updates from other users

## Import and export

- [ ] Export a page as Markdown

## Version history

- [ ] Page snapshots and a history list
- [ ] Restore a page to an earlier snapshot

## Offline

- [ ] Offline banner when the connection drops
- [ ] Queue edits made offline and sync them on reconnect
