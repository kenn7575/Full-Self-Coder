import { readFileSync } from "node:fs"
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing"
import { doc, getDoc, setDoc } from "firebase/firestore"
import { getBytes, ref, uploadBytes } from "firebase/storage"
import { afterAll, beforeAll, describe, it } from "vitest"

let env: RulesTestEnvironment

function hostPort(envVar: string, fallback: string) {
  const [host, port] = (process.env[envVar] ?? fallback).split(":")
  return { host, port: Number(port) }
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-fsc",
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      ...hostPort("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080"),
    },
    storage: {
      rules: readFileSync("storage.rules", "utf8"),
      ...hostPort("FIREBASE_STORAGE_EMULATOR_HOST", "127.0.0.1:9199"),
    },
  })
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "users/u1/events/e1"), { type: "x" })
    await setDoc(doc(ctx.firestore(), "other/o1"), { a: 1 })
  })
})

afterAll(async () => {
  await env?.cleanup()
})

describe("firestore rules", () => {
  it("owner can read own events", async () => {
    const db = env.authenticatedContext("u1").firestore()
    await assertSucceeds(getDoc(doc(db, "users/u1/events/e1")))
  })

  it("other user cannot read", async () => {
    const db = env.authenticatedContext("u2").firestore()
    await assertFails(getDoc(doc(db, "users/u1/events/e1")))
  })

  it("unauthenticated cannot read", async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, "users/u1/events/e1")))
  })

  it("owner cannot write", async () => {
    const db = env.authenticatedContext("u1").firestore()
    await assertFails(setDoc(doc(db, "users/u1/events/e2"), { type: "x" }))
  })

  it("other collections denied", async () => {
    const db = env.authenticatedContext("u1").firestore()
    await assertFails(getDoc(doc(db, "other/o1")))
    await assertFails(getDoc(doc(db, "users/u1")))
  })
})

describe("storage rules", () => {
  it("storage read and write denied", async () => {
    const storage = env.authenticatedContext("u1").storage()
    const file = ref(storage, "files/a.txt")
    await assertFails(getBytes(file))
    await assertFails(uploadBytes(file, new Uint8Array([1])))
  })
})
