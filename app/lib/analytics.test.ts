import { beforeEach, describe, expect, it } from "vitest"
import { applyOptOutParam, isOptedOut, OPT_OUT_KEY } from "./analytics"

describe("analytics opt-out", () => {
  beforeEach(() => localStorage.clear())

  it("is on by default", () => {
    expect(applyOptOutParam("")).toBe(false)
    expect(isOptedOut()).toBe(false)
  })

  it("?analytics=off opts the device out and remembers it", () => {
    expect(applyOptOutParam("?analytics=off")).toBe(true)
    expect(localStorage.getItem(OPT_OUT_KEY)).toBe("1")
    expect(applyOptOutParam("")).toBe(true)
  })

  it("?analytics=on opts back in", () => {
    applyOptOutParam("?analytics=off")
    expect(applyOptOutParam("?analytics=on")).toBe(false)
    expect(isOptedOut()).toBe(false)
  })
})
