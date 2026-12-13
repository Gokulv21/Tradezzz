export type ExecutionMode = "USER_CONFIRMED" | "AUTOMATED";

export interface ModeSwitchGateInput {
  targetMode: ExecutionMode;
  explicitConsent: boolean;
  hasOrderCapableBroker: boolean;
  algoEmpanelmentVerified: boolean;
  staticIpVerified: boolean;
  killSwitchActive: boolean;
}

export interface ModeSwitchGateResult {
  allowed: boolean;
  reason: string | null;
}

/**
 * Enforces regulatory, broker, and safety gates before enabling Mode C (AUTOMATED).
 * Switching back to Mode B (USER_CONFIRMED) is always allowed immediately.
 */
export function evaluateExecutionModeSwitch(
  input: ModeSwitchGateInput,
): ModeSwitchGateResult {
  if (input.targetMode === "USER_CONFIRMED") {
    return { allowed: true, reason: null };
  }

  if (input.killSwitchActive) {
    return {
      allowed: false,
      reason: "Cannot enable Automated Execution while Emergency Kill Switch is active.",
    };
  }
  if (!input.explicitConsent) {
    return {
      allowed: false,
      reason: "Explicit user consent for Automated Execution (Mode C) is required.",
    };
  }
  if (!input.hasOrderCapableBroker) {
    return {
      allowed: false,
      reason: "An active connected broker with order-placement permission is required.",
    };
  }
  if (!input.algoEmpanelmentVerified || !input.staticIpVerified) {
    return {
      allowed: false,
      reason:
        "SEBI/Exchange algo empanelment and static IP whitelisting must be verified before enabling Mode C.",
    };
  }

  return { allowed: true, reason: null };
}
