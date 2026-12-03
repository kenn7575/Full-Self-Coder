import type { DeploymentInfo } from "@/lib/releases"

/** Text shown for a release's deployment when there is no link to show. */
export function deploymentLabel(deployment: DeploymentInfo): string {
  switch (deployment.status) {
    case "ready":
      return "deployed"
    case "failed":
      return "deploy failed"
    case "pending":
      return "deploying…"
  }
}
