"use client"

import { PlusIcon } from "lucide-react"
import { useFormStatus } from "react-dom"

import { createPageAction } from "@/app/(app)/page-actions"
import { Button } from "@/components/ui/button"

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button
      type="submit"
      variant="ghost"
      disabled={pending}
      className="w-full justify-start"
    >
      <PlusIcon data-icon="inline-start" />
      New page
    </Button>
  )
}

/** Sidebar button that creates an untitled page in the active workspace. */
export function NewPageButton() {
  return (
    <form action={createPageAction}>
      <SubmitButton />
    </form>
  )
}
