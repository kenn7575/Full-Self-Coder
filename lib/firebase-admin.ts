import "server-only"

import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app"
import { getAuth, type Auth } from "firebase-admin/auth"
import { getFirestore, type Firestore } from "firebase-admin/firestore"
import { getStorage, type Storage } from "firebase-admin/storage"

type FirebaseAdmin = { auth: Auth; firestore: Firestore; storage: Storage }

let cached: FirebaseAdmin | undefined

function initApp(): App {
  const existing = getApps()[0]
  if (existing) return existing

  const serviceAccount = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT
  const storageBucket = process.env.FIREBASE_STORAGE_BUCKET || undefined

  if (serviceAccount) {
    return initializeApp({
      credential: cert(JSON.parse(serviceAccount)),
      ...(storageBucket && { storageBucket }),
    })
  }
  // Emulator mode: the SDK picks up FIRESTORE_EMULATOR_HOST etc. itself.
  return initializeApp({
    credential: applicationDefault(),
    projectId: process.env.GCLOUD_PROJECT ?? "demo-fsc",
    ...(storageBucket && { storageBucket }),
  })
}

export function getFirebaseAdmin(): FirebaseAdmin {
  if (!cached) {
    const app = initApp()
    cached = {
      auth: getAuth(app),
      firestore: getFirestore(app),
      storage: getStorage(app),
    }
  }
  return cached
}
