"use client"

import {
  CornerUpRightIcon,
  FilePlusIcon,
  MoreHorizontalIcon,
  Trash2Icon,
} from "lucide-react"
import { useState, useTransition } from "react"

import {
  createSubPageAction,
  trashPageAction,
  movePageAction,
} from "@/app/(app)/page-actions"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { displayPageTitle } from "@/lib/page-title"
import type { PageMoveTarget } from "@/lib/page-tree"

// Radio value for "no parent"; page ids are never empty, so it can't collide.
const TOP_LEVEL = ""

/**
 * "…" menu on a page: "Add sub-page", "Move to" (the top level, or any page
 * that isn't this page or nested under it) and a confirmed "Move to trash".
 */
export function PageMenu({
  pageId,
  parentId,
  moveTargets,
}: {
  pageId: string
  parentId: string | null
  moveTargets: PageMoveTarget[]
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [moveError, setMoveError] = useState<string>()
  const [isPending, startTransition] = useTransition()

  function onAddSubPage() {
    startTransition(async () => {
      await createSubPageAction(pageId)
    })
  }

  function onMove(value: string) {
    const newParentId = value === TOP_LEVEL ? null : value
    if (newParentId === parentId) return
    setMoveError(undefined)
    startTransition(async () => {
      const result = await movePageAction(pageId, newParentId)
      if (result.error) setMoveError(result.error)
    })
  }

  function onTrash() {
    startTransition(async () => {
      await trashPageAction(pageId)
    })
  }

  return (
    <div className="flex shrink-0 items-center gap-2">
      {moveError ? (
        <p role="alert" className="text-xs text-destructive">
          {moveError}
        </p>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon" aria-label="Page actions" />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuGroup>
            <DropdownMenuItem disabled={isPending} onClick={onAddSubPage}>
              <FilePlusIcon />
              Add sub-page
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={isPending}>
                <CornerUpRightIcon />
                Move to
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 max-w-64 overflow-y-auto">
                <DropdownMenuRadioGroup
                  value={parentId ?? TOP_LEVEL}
                  onValueChange={onMove}
                >
                  <DropdownMenuRadioItem value={TOP_LEVEL} closeOnClick>
                    Top level
                  </DropdownMenuRadioItem>
                  {moveTargets.map((target) => (
                    <DropdownMenuRadioItem
                      key={target.id}
                      value={target.id}
                      closeOnClick
                      // Indent nested pages to mirror the sidebar tree.
                      style={{ paddingLeft: `${0.5 + target.depth * 0.75}rem` }}
                    >
                      <span className="truncate">
                        {displayPageTitle(target.title)}
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setConfirmOpen(true)}
            >
              <Trash2Icon />
              Move to trash
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move this page to trash?</AlertDialogTitle>
            <AlertDialogDescription>
              The page and its sub-pages are hidden for everyone in this
              workspace. Nothing is deleted: they stay in the trash.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={onTrash}
            >
              Move to trash
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
