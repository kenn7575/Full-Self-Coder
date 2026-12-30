"use client"

import { cn } from "cn"
import { FileTextIcon, Trash2Icon, Undo2Icon } from "lucide-react"
import { useId, useState, useTransition } from "react"

import {
  deletePageForeverAction,
  restorePageAction,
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
import { displayPageTitle } from "@/lib/page-title"

/**
 * One page in the trash, with "Restore" and a confirmed "Delete forever".
 * `trashedLabel` is preformatted on the server so it can't differ between
 * server and client renders.
 */
export function TrashItem({
  pageId,
  title,
  trashedAt,
  trashedLabel,
}: {
  pageId: string
  title: string
  trashedAt: string
  trashedLabel: string
}) {
  const titleId = useId()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  function onRestore() {
    startTransition(async () => {
      await restorePageAction(pageId)
    })
  }

  function onDelete() {
    startTransition(async () => {
      await deletePageForeverAction(pageId)
      setConfirmOpen(false)
    })
  }

  return (
    // The actions wrap under the title on narrow screens.
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-2 hover:bg-muted/50">
      <FileTextIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
      <div className="flex min-w-0 flex-1 basis-48 flex-col">
        <span
          id={titleId}
          className={cn(
            "truncate text-sm",
            !title.trim() && "text-muted-foreground"
          )}
        >
          {displayPageTitle(title)}
        </span>
        <span className="text-xs text-muted-foreground">
          Trashed <time dateTime={trashedAt}>{trashedLabel}</time>
        </span>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          disabled={isPending}
          aria-describedby={titleId}
          onClick={onRestore}
        >
          <Undo2Icon data-icon="inline-start" />
          Restore
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          disabled={isPending}
          aria-describedby={titleId}
          onClick={() => setConfirmOpen(true)}
        >
          <Trash2Icon data-icon="inline-start" />
          Delete forever
        </Button>
      </div>
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this page forever?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{displayPageTitle(title)}&rdquo;, the sub-pages trashed
              with it and all their content are permanently deleted for everyone
              in this workspace. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={onDelete}
            >
              Delete forever
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  )
}
