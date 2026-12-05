import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
} from "firebase/app"
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth"
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore"

type FirebaseClient = {
  app: FirebaseApp
  auth: Auth
  firestore: Firestore
}

let cached: FirebaseClient | undefined

/** The shared Firebase web app (realtime listener and analytics). */
export function getFirebaseApp(): FirebaseApp {
  return getApps().length
    ? getApp()
    : initializeApp({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "demo-fsc",
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
        measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
      })
}

/** Memoised so emulators are connected once per page lifetime. */
export function getFirebaseClient(): FirebaseClient {
  if (cached) return cached

  const app = getFirebaseApp()
  const auth = getAuth(app)
  const firestore = getFirestore(app)

  if (process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "true") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    })
    connectFirestoreEmulator(firestore, "127.0.0.1", 8080)
  }

  cached = { app, auth, firestore }
  return cached
}
