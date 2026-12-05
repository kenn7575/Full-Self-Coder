import { getAnalytics, isSupported } from "firebase/analytics"
import { getFirebaseApp } from "./firebase-client"

/**
 * Starts Firebase Analytics (Google Analytics 4) in the browser. Page views,
 * including client-side navigations, are logged automatically. Loaded lazily
 * from instrumentation-client.ts only when FIREBASE_ANALYTICS_ENABLED is set.
 */
export async function initAnalytics() {
  if (!(await isSupported())) return
  getAnalytics(getFirebaseApp())
}
