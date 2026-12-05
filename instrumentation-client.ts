// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs"

Sentry.init({
  // Production only; see lib/sentry-enabled.ts.
  enabled: process.env.SENTRY_ENABLED === "true",

  // From the environment, never source: see lib/sentry-enabled.ts.
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Add optional integrations for additional features
  integrations: [Sentry.replayIntegration()],

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,

  // Define how likely Replay events are sampled.
  // This sets the sample rate to be 10%. You may want this to be 100% while
  // in development and sample at a lower rate in production
  replaysSessionSampleRate: 0.1,

  // Define how likely Replay events are sampled when an error occurs.
  replaysOnErrorSampleRate: 1.0,

  dataCollection: {
    // To disable sending user data and HTTP bodies, uncomment the lines below. For more info visit:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#dataCollection
    // userInfo: false,
    // httpBodies: [],
  },
})

// Firebase Analytics: production only; see lib/firebase-analytics-enabled.ts.
// Imported lazily so the SDK is only fetched when analytics is enabled.
if (process.env.FIREBASE_ANALYTICS_ENABLED === "true") {
  import("@/lib/firebase-analytics")
    .then(({ initAnalytics }) => initAnalytics())
    .catch((error) => Sentry.captureException(error))
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
