import Link from "next/link"

import { UserMenu } from "@/components/auth/user-menu"
import { UserProvider } from "@/components/auth/user-provider"
import { FavouritesList } from "@/components/pages/favourites-list"
import { NewPageButton } from "@/components/pages/new-page-button"
import { PageTree } from "@/components/pages/page-tree"
import { QuickFind } from "@/components/pages/quick-find"
import { TrashLink } from "@/components/pages/trash-link"
import { AppSidebar, SidebarToggle } from "@/components/sidebar/app-sidebar"
import { WorkspaceSwitcher } from "@/components/workspaces/workspace-switcher"
import { listFavouritePages } from "@/lib/favourites"
import { listPagesForWorkspace } from "@/lib/pages"
import { requireUser } from "@/lib/session"
import {
  ensurePersonalWorkspace,
  getWorkspaceSwitcherState,
} from "@/lib/workspaces"

/**
 * Auth gate and app shell for everything under app/(app).
 *
 * The proxy already redirected requests without a session cookie; this is
 * the authoritative check that the session is actually valid. Pages and
 * Server Actions that touch user data should still call `requireUser()`
 * themselves, because layouts don't re-run on every client navigation.
 */
export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUser()

  // Sign-up creates the personal workspace; this backfills users who signed
  // up before workspaces existed or whose sign-up hook failed.
  await ensurePersonalWorkspace(user)
  const { workspaces, activeWorkspaceId } = await getWorkspaceSwitcherState(
    user.id
  )
  const [pages, favourites] = activeWorkspaceId
    ? await Promise.all([
        listPagesForWorkspace(user.id, activeWorkspaceId),
        listFavouritePages(user.id, activeWorkspaceId),
      ])
    : [[], []]

  return (
    <UserProvider user={user}>
      <div className="flex min-h-svh flex-col md:flex-row">
        <AppSidebar>
          <WorkspaceSwitcher
            workspaces={workspaces}
            activeWorkspaceId={activeWorkspaceId}
          />
          <QuickFind pages={pages} workspaceId={activeWorkspaceId} />
          <NewPageButton />
          {/* Capped on small screens, where the sidebar stacks above the page. */}
          <div className="flex max-h-48 min-h-0 flex-1 flex-col gap-4 overflow-y-auto md:max-h-none">
            <FavouritesList pages={favourites} />
            <PageTree pages={pages} />
          </div>
          <TrashLink />
        </AppSidebar>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
            <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-6">
              <div className="flex items-center gap-3">
                <SidebarToggle />
                <nav aria-label="Main" className="flex items-center gap-6">
                  <Link
                    href="/app"
                    className="text-sm font-medium tracking-tight"
                  >
                    next-app
                  </Link>
                  <Link
                    href="/releases"
                    className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline"
                  >
                    Releases
                  </Link>
                </nav>
              </div>
              <UserMenu />
            </div>
          </header>
          <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
            {children}
          </main>
        </div>
      </div>
    </UserProvider>
  )
}
