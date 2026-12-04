"use client"

import { useActionState } from "react"

import {
  createWorkspaceAction,
  type CreateWorkspaceState,
} from "@/app/(app)/workspace-actions"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"

const initialState: CreateWorkspaceState = {}

export function NewWorkspaceForm() {
  const [state, formAction, isPending] = useActionState(
    createWorkspaceAction,
    initialState
  )

  return (
    <form action={formAction} noValidate>
      <FieldGroup>
        <Field data-invalid={state.error ? true : undefined}>
          <FieldLabel htmlFor="workspace-name">Workspace name</FieldLabel>
          <Input
            id="workspace-name"
            name="name"
            autoComplete="off"
            autoFocus
            required
            maxLength={64}
            defaultValue={state.name}
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? "workspace-name-error" : undefined}
          />
          {state.error && (
            <FieldError id="workspace-name-error">{state.error}</FieldError>
          )}
        </Field>
        <Field orientation="horizontal">
          <Button type="submit" disabled={isPending}>
            Create workspace
          </Button>
        </Field>
      </FieldGroup>
    </form>
  )
}
