import { expect, test } from "vitest"

import { cn } from "@/lib/utils"

test("cn joins truthy class names", () => {
  expect(cn("a", false && "b", "c")).toBe("a c")
})
