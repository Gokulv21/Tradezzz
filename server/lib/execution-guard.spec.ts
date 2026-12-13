import { describe, expect, it } from "vitest";
import { evaluateExecutionModeSwitch } from "./execution-guard";

describe("Phase 7 Execution Mode & Compliance Guard", () => {
  it("always allows switching back to Mode B (USER_CONFIRMED)", () => {
    const res = evaluateExecutionModeSwitch({
      targetMode: "USER_CONFIRMED",
      explicitConsent: false,
      hasOrderCapableBroker: false,
      algoEmpanelmentVerified: false,
      staticIpVerified: false,
      killSwitchActive: true,
    });
    expect(res.allowed).toBe(true);
  });

  it("blocks Mode C (AUTOMATED) without broker, consent, and compliance gates", () => {
    const res = evaluateExecutionModeSwitch({
      targetMode: "AUTOMATED",
      explicitConsent: true,
      hasOrderCapableBroker: false,
      algoEmpanelmentVerified: false,
      staticIpVerified: false,
      killSwitchActive: false,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain("broker");
  });

  it("allows Mode C (AUTOMATED) only when all safety and compliance gates pass", () => {
    const res = evaluateExecutionModeSwitch({
      targetMode: "AUTOMATED",
      explicitConsent: true,
      hasOrderCapableBroker: true,
      algoEmpanelmentVerified: true,
      staticIpVerified: true,
      killSwitchActive: false,
    });
    expect(res.allowed).toBe(true);
  });
});
