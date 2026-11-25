"use client"

import { useEffect, useRef } from "react"
import { signInWithCustomToken } from "firebase/auth"
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from "firebase/firestore"

import { getFirebaseClient } from "@/lib/firebase-client"
import type { RealtimeEvent } from "@/lib/realtime/events"

type FeedEvent = RealtimeEvent & { id: string }

/** Subscribes to the signed-in user's event feed; calls onEvent for events created after mount. */
export function useRealtimeEvents(onEvent: (e: FeedEvent) => void): void {
  const onEventRef = useRef(onEvent)
  useEffect(() => {
    onEventRef.current = onEvent
  })

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | undefined
    const mountedAt = Timestamp.now()

    async function start() {
      try {
        const res = await fetch("/api/realtime/token")
        if (!res.ok || cancelled) return
        const { token } = (await res.json()) as { token: string }

        const { auth, firestore } = getFirebaseClient()
        const credential = await signInWithCustomToken(auth, token)
        if (cancelled) return

        const q = query(
          collection(firestore, "users", credential.user.uid, "events"),
          where("at", ">", mountedAt),
          orderBy("at")
        )
        unsubscribe = onSnapshot(q, (snapshot) => {
          for (const change of snapshot.docChanges()) {
            if (change.type !== "added") continue
            onEventRef.current({
              ...(change.doc.data() as RealtimeEvent),
              id: change.doc.id,
            })
          }
        })
      } catch (error) {
        console.error("realtime events unavailable", error)
      }
    }
    void start()

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])
}
