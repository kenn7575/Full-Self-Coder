"use client"

import { Loader2Icon } from "lucide-react"
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

type TestSignInFormProps = {
  email: string
  password: string
  callbackUrl: string
}

/** Test-only email/password sign-in; the page renders it only when enabled. */
export function TestSignInForm({
  email: initialEmail,
  password: initialPassword,
  callbackUrl,
}: TestSignInFormProps) {
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState(initialPassword)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const { error } = await authClient.signIn.email({
      email,
      password,
      callbackURL: callbackUrl,
    })
    // On success better-auth navigates to callbackURL.
    if (error) {
      setError(error.message ?? "Could not sign in.")
      setPending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="test-email">Test email</Label>
        <Input
          id="test-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="test-password">Test password</Label>
        <Input
          id="test-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button
        type="submit"
        variant="outline"
        className="h-9 w-full text-sm"
        disabled={pending}
      >
        {pending ? (
          <Loader2Icon className="animate-spin" data-icon="inline-start" />
        ) : null}
        Sign in as test user
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  )
}
