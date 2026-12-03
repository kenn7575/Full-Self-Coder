import { describe, expect, it } from "vitest"
import { deploymentLabel } from "@/components/releases/deployment-label"

describe("deploymentLabel", () => {
  it("says deployed when ready without a public URL", () => {
    // Issue #6: a ready release with no public URL used to read "deploying…".
    expect(deploymentLabel({ status: "ready" })).toBe("deployed")
  })
  it("labels failed and pending deployments", () => {
    expect(deploymentLabel({ status: "failed" })).toBe("deploy failed")
    expect(deploymentLabel({ status: "pending" })).toBe("deploying…")
  })
})
